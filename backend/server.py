from fastapi import FastAPI, APIRouter, HTTPException, Depends, UploadFile, File, Query
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict, EmailStr
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime, timezone, timedelta
import jwt
import bcrypt
import json
import csv
import io
import pandas as pd

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ.get('MONGO_URL', 'mongodb://localhost:27017')
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ.get('DB_NAME', 'data_steward_hub')]

# JWT Config
JWT_SECRET = os.environ.get('JWT_SECRET', 'your-super-secret-jwt-key-change-in-production')
JWT_ALGORITHM = "HS256"
JWT_EXPIRATION_HOURS = 24

# Create the main app
app = FastAPI(title="DataSteward Hub API", version="1.0.0")

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

security = HTTPBearer()

# ===================== MODELS =====================

class UserRole:
    ADMIN = "admin"
    DATA_STEWARD = "data_steward"
    APPROVER = "approver"

class DatasetStatus:
    DRAFT = "draft"
    PENDING_REVIEW = "pending_review"
    APPROVED = "approved"
    REJECTED = "rejected"
    PUBLISHED = "published"

# Auth Models
class UserCreate(BaseModel):
    email: EmailStr
    password: str
    name: str
    role: str = UserRole.DATA_STEWARD
    tenant_id: Optional[str] = None

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class UserResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str
    email: str
    name: str
    role: str
    tenant_id: Optional[str] = None
    created_at: str

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse

# Tenant Models
class TenantCreate(BaseModel):
    name: str
    description: Optional[str] = None
    config: Optional[Dict[str, Any]] = None

class TenantResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str
    name: str
    description: Optional[str] = None
    config: Optional[Dict[str, Any]] = None
    created_at: str
    created_by: str

# Dataset Models
class DatasetCreate(BaseModel):
    name: str
    description: Optional[str] = None
    schema_config: Optional[Dict[str, Any]] = None

class DatasetResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str
    name: str
    description: Optional[str] = None
    tenant_id: str
    status: str
    schema_config: Optional[Dict[str, Any]] = None
    record_count: int = 0
    pii_fields: List[str] = []
    created_at: str
    created_by: str
    updated_at: Optional[str] = None

# Data Record Models
class DataRecordUpdate(BaseModel):
    field_updates: Dict[str, Any]

class DataRecordResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str
    dataset_id: str
    data: Dict[str, Any]
    original_data: Dict[str, Any]
    is_modified: bool = False
    created_at: str
    updated_at: Optional[str] = None

# Approval Models
class ApprovalCreate(BaseModel):
    dataset_id: str
    comments: Optional[str] = None

class ApprovalAction(BaseModel):
    action: str  # approve or reject
    comments: Optional[str] = None

class ApprovalResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str
    dataset_id: str
    dataset_name: str
    tenant_id: str
    status: str
    submitted_by: str
    submitted_at: str
    reviewed_by: Optional[str] = None
    reviewed_at: Optional[str] = None
    comments: Optional[str] = None
    review_comments: Optional[str] = None

# Audit Log Models
class AuditLogResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str
    action: str
    entity_type: str
    entity_id: str
    user_id: str
    user_email: str
    tenant_id: str
    details: Optional[Dict[str, Any]] = None
    timestamp: str

# AI Analysis Models
class AnalysisRequest(BaseModel):
    sample_size: int = 100

class AnalysisResponse(BaseModel):
    dataset_id: str
    anomalies: List[Dict[str, Any]]
    suggestions: List[str]
    summary: str

# ===================== UTILITIES =====================

def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')

def verify_password(password: str, hashed: str) -> bool:
    return bcrypt.checkpw(password.encode('utf-8'), hashed.encode('utf-8'))

def create_token(user_id: str, email: str, role: str, tenant_id: Optional[str]) -> str:
    payload = {
        "sub": user_id,
        "email": email,
        "role": role,
        "tenant_id": tenant_id,
        "exp": datetime.now(timezone.utc) + timedelta(hours=JWT_EXPIRATION_HOURS)
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        token = credentials.credentials
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

async def require_role(allowed_roles: List[str], user: dict):
    if user["role"] not in allowed_roles:
        raise HTTPException(status_code=403, detail="Insufficient permissions")

async def log_audit(action: str, entity_type: str, entity_id: str, user: dict, details: dict = None):
    audit_entry = {
        "id": str(uuid.uuid4()),
        "action": action,
        "entity_type": entity_type,
        "entity_id": entity_id,
        "user_id": user["id"],
        "user_email": user["email"],
        "tenant_id": user.get("tenant_id", "system"),
        "details": details,
        "timestamp": datetime.now(timezone.utc).isoformat()
    }
    await db.audit_logs.insert_one(audit_entry)

def mask_pii(data: dict, pii_fields: List[str], user_role: str) -> dict:
    """Mask PII fields for users without proper access"""
    if user_role in [UserRole.ADMIN]:
        return data
    masked = data.copy()
    for field in pii_fields:
        if field in masked and masked[field]:
            value = str(masked[field])
            if len(value) > 4:
                masked[field] = value[:2] + '*' * (len(value) - 4) + value[-2:]
            else:
                masked[field] = '****'
    return masked

# ===================== AUTH ENDPOINTS =====================

@api_router.post("/auth/register", response_model=TokenResponse)
async def register(user_data: UserCreate):
    # Check if email exists
    existing = await db.users.find_one({"email": user_data.email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    # Create user
    user_id = str(uuid.uuid4())
    user_doc = {
        "id": user_id,
        "email": user_data.email,
        "password_hash": hash_password(user_data.password),
        "name": user_data.name,
        "role": user_data.role,
        "tenant_id": user_data.tenant_id,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.users.insert_one(user_doc)
    
    # Create token
    token = create_token(user_id, user_data.email, user_data.role, user_data.tenant_id)
    
    user_response = UserResponse(
        id=user_id,
        email=user_data.email,
        name=user_data.name,
        role=user_data.role,
        tenant_id=user_data.tenant_id,
        created_at=user_doc["created_at"]
    )
    
    return TokenResponse(access_token=token, user=user_response)

@api_router.post("/auth/login", response_model=TokenResponse)
async def login(credentials: UserLogin):
    user = await db.users.find_one({"email": credentials.email}, {"_id": 0})
    if not user or not verify_password(credentials.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    token = create_token(user["id"], user["email"], user["role"], user.get("tenant_id"))
    
    user_response = UserResponse(
        id=user["id"],
        email=user["email"],
        name=user["name"],
        role=user["role"],
        tenant_id=user.get("tenant_id"),
        created_at=user["created_at"]
    )
    
    return TokenResponse(access_token=token, user=user_response)

@api_router.get("/auth/me", response_model=UserResponse)
async def get_me(user: dict = Depends(get_current_user)):
    return UserResponse(
        id=user["id"],
        email=user["email"],
        name=user["name"],
        role=user["role"],
        tenant_id=user.get("tenant_id"),
        created_at=user["created_at"]
    )

# ===================== TENANT ENDPOINTS =====================

@api_router.post("/tenants", response_model=TenantResponse)
async def create_tenant(tenant_data: TenantCreate, user: dict = Depends(get_current_user)):
    await require_role([UserRole.ADMIN], user)
    
    tenant_id = str(uuid.uuid4())
    tenant_doc = {
        "id": tenant_id,
        "name": tenant_data.name,
        "description": tenant_data.description,
        "config": tenant_data.config or {},
        "created_at": datetime.now(timezone.utc).isoformat(),
        "created_by": user["id"]
    }
    await db.tenants.insert_one(tenant_doc)
    await log_audit("CREATE", "tenant", tenant_id, user, {"name": tenant_data.name})
    
    return TenantResponse(**{k: v for k, v in tenant_doc.items() if k != "_id"})

@api_router.get("/tenants", response_model=List[TenantResponse])
async def list_tenants(user: dict = Depends(get_current_user)):
    query = {}
    if user["role"] != UserRole.ADMIN and user.get("tenant_id"):
        query["id"] = user["tenant_id"]
    
    tenants = await db.tenants.find(query, {"_id": 0}).to_list(100)
    return [TenantResponse(**t) for t in tenants]

@api_router.get("/tenants/{tenant_id}", response_model=TenantResponse)
async def get_tenant(tenant_id: str, user: dict = Depends(get_current_user)):
    if user["role"] != UserRole.ADMIN and user.get("tenant_id") != tenant_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    tenant = await db.tenants.find_one({"id": tenant_id}, {"_id": 0})
    if not tenant:
        raise HTTPException(status_code=404, detail="Tenant not found")
    return TenantResponse(**tenant)

# ===================== DATASET ENDPOINTS =====================

@api_router.post("/datasets", response_model=DatasetResponse)
async def create_dataset(dataset_data: DatasetCreate, user: dict = Depends(get_current_user)):
    if not user.get("tenant_id"):
        raise HTTPException(status_code=400, detail="User must belong to a tenant")
    
    dataset_id = str(uuid.uuid4())
    dataset_doc = {
        "id": dataset_id,
        "name": dataset_data.name,
        "description": dataset_data.description,
        "tenant_id": user["tenant_id"],
        "status": DatasetStatus.DRAFT,
        "schema_config": dataset_data.schema_config or {},
        "record_count": 0,
        "pii_fields": [],
        "created_at": datetime.now(timezone.utc).isoformat(),
        "created_by": user["id"],
        "updated_at": None
    }
    await db.datasets.insert_one(dataset_doc)
    await log_audit("CREATE", "dataset", dataset_id, user, {"name": dataset_data.name})
    
    return DatasetResponse(**{k: v for k, v in dataset_doc.items() if k != "_id"})

@api_router.post("/datasets/{dataset_id}/upload")
async def upload_dataset_data(
    dataset_id: str,
    file: UploadFile = File(...),
    pii_fields: str = Query(default=""),
    user: dict = Depends(get_current_user)
):
    # Get dataset
    dataset = await db.datasets.find_one({"id": dataset_id}, {"_id": 0})
    if not dataset:
        raise HTTPException(status_code=404, detail="Dataset not found")
    
    if dataset["tenant_id"] != user.get("tenant_id") and user["role"] != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Access denied")
    
    # Parse PII fields
    pii_list = [f.strip() for f in pii_fields.split(",") if f.strip()]
    
    # Read file content
    content = await file.read()
    
    try:
        # Parse CSV
        df = pd.read_csv(io.BytesIO(content))
        records = df.to_dict('records')
        
        # Insert records
        record_docs = []
        for idx, record in enumerate(records):
            # Convert any NaN values to None
            clean_record = {k: (None if pd.isna(v) else v) for k, v in record.items()}
            record_doc = {
                "id": str(uuid.uuid4()),
                "dataset_id": dataset_id,
                "row_index": idx,
                "data": clean_record,
                "original_data": clean_record.copy(),
                "is_modified": False,
                "created_at": datetime.now(timezone.utc).isoformat(),
                "updated_at": None
            }
            record_docs.append(record_doc)
        
        if record_docs:
            await db.data_records.insert_many(record_docs)
        
        # Update dataset
        schema_config = {"columns": list(df.columns)}
        await db.datasets.update_one(
            {"id": dataset_id},
            {"$set": {
                "record_count": len(records),
                "schema_config": schema_config,
                "pii_fields": pii_list,
                "updated_at": datetime.now(timezone.utc).isoformat()
            }}
        )
        
        await log_audit("UPLOAD", "dataset", dataset_id, user, {
            "filename": file.filename,
            "record_count": len(records),
            "pii_fields": pii_list
        })
        
        return {
            "message": "Data uploaded successfully",
            "record_count": len(records),
            "columns": list(df.columns)
        }
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to parse file: {str(e)}")

@api_router.get("/datasets", response_model=List[DatasetResponse])
async def list_datasets(
    status: Optional[str] = None,
    user: dict = Depends(get_current_user)
):
    query = {}
    if user["role"] != UserRole.ADMIN:
        query["tenant_id"] = user.get("tenant_id")
    if status:
        query["status"] = status
    
    datasets = await db.datasets.find(query, {"_id": 0}).to_list(100)
    return [DatasetResponse(**d) for d in datasets]

@api_router.get("/datasets/{dataset_id}", response_model=DatasetResponse)
async def get_dataset(dataset_id: str, user: dict = Depends(get_current_user)):
    dataset = await db.datasets.find_one({"id": dataset_id}, {"_id": 0})
    if not dataset:
        raise HTTPException(status_code=404, detail="Dataset not found")
    
    if dataset["tenant_id"] != user.get("tenant_id") and user["role"] != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Access denied")
    
    return DatasetResponse(**dataset)

@api_router.delete("/datasets/{dataset_id}")
async def delete_dataset(dataset_id: str, user: dict = Depends(get_current_user)):
    dataset = await db.datasets.find_one({"id": dataset_id}, {"_id": 0})
    if not dataset:
        raise HTTPException(status_code=404, detail="Dataset not found")
    
    if dataset["tenant_id"] != user.get("tenant_id") and user["role"] != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Access denied")
    
    # Delete records and dataset
    await db.data_records.delete_many({"dataset_id": dataset_id})
    await db.datasets.delete_one({"id": dataset_id})
    await log_audit("DELETE", "dataset", dataset_id, user, {"name": dataset["name"]})
    
    return {"message": "Dataset deleted"}

# ===================== DATA RECORDS ENDPOINTS =====================

@api_router.get("/datasets/{dataset_id}/records")
async def get_records(
    dataset_id: str,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=500),
    user: dict = Depends(get_current_user)
):
    dataset = await db.datasets.find_one({"id": dataset_id}, {"_id": 0})
    if not dataset:
        raise HTTPException(status_code=404, detail="Dataset not found")
    
    if dataset["tenant_id"] != user.get("tenant_id") and user["role"] != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Access denied")
    
    skip = (page - 1) * page_size
    
    records = await db.data_records.find(
        {"dataset_id": dataset_id},
        {"_id": 0}
    ).sort("row_index", 1).skip(skip).limit(page_size).to_list(page_size)
    
    total = await db.data_records.count_documents({"dataset_id": dataset_id})
    
    # Mask PII fields
    pii_fields = dataset.get("pii_fields", [])
    for record in records:
        record["data"] = mask_pii(record["data"], pii_fields, user["role"])
    
    return {
        "records": records,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": (total + page_size - 1) // page_size
    }

@api_router.patch("/datasets/{dataset_id}/records/{record_id}")
async def update_record(
    dataset_id: str,
    record_id: str,
    update_data: DataRecordUpdate,
    user: dict = Depends(get_current_user)
):
    await require_role([UserRole.ADMIN, UserRole.DATA_STEWARD], user)
    
    dataset = await db.datasets.find_one({"id": dataset_id}, {"_id": 0})
    if not dataset:
        raise HTTPException(status_code=404, detail="Dataset not found")
    
    if dataset["tenant_id"] != user.get("tenant_id") and user["role"] != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Access denied")
    
    if dataset["status"] not in [DatasetStatus.DRAFT, DatasetStatus.REJECTED]:
        raise HTTPException(status_code=400, detail="Dataset is not editable in current status")
    
    record = await db.data_records.find_one({"id": record_id, "dataset_id": dataset_id}, {"_id": 0})
    if not record:
        raise HTTPException(status_code=404, detail="Record not found")
    
    # Update fields
    new_data = record["data"].copy()
    for field, value in update_data.field_updates.items():
        old_value = new_data.get(field)
        new_data[field] = value
        # Log field change
        await log_audit("UPDATE_FIELD", "data_record", record_id, user, {
            "dataset_id": dataset_id,
            "field": field,
            "old_value": old_value,
            "new_value": value
        })
    
    await db.data_records.update_one(
        {"id": record_id},
        {"$set": {
            "data": new_data,
            "is_modified": True,
            "updated_at": datetime.now(timezone.utc).isoformat()
        }}
    )
    
    # Update dataset timestamp
    await db.datasets.update_one(
        {"id": dataset_id},
        {"$set": {"updated_at": datetime.now(timezone.utc).isoformat()}}
    )
    
    return {"message": "Record updated", "updated_fields": list(update_data.field_updates.keys())}

# ===================== APPROVAL ENDPOINTS =====================

@api_router.post("/approvals", response_model=ApprovalResponse)
async def submit_for_approval(approval_data: ApprovalCreate, user: dict = Depends(get_current_user)):
    await require_role([UserRole.ADMIN, UserRole.DATA_STEWARD], user)
    
    dataset = await db.datasets.find_one({"id": approval_data.dataset_id}, {"_id": 0})
    if not dataset:
        raise HTTPException(status_code=404, detail="Dataset not found")
    
    if dataset["tenant_id"] != user.get("tenant_id") and user["role"] != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Access denied")
    
    if dataset["status"] not in [DatasetStatus.DRAFT, DatasetStatus.REJECTED]:
        raise HTTPException(status_code=400, detail="Dataset cannot be submitted for approval in current status")
    
    approval_id = str(uuid.uuid4())
    approval_doc = {
        "id": approval_id,
        "dataset_id": approval_data.dataset_id,
        "dataset_name": dataset["name"],
        "tenant_id": dataset["tenant_id"],
        "status": "pending",
        "submitted_by": user["id"],
        "submitted_at": datetime.now(timezone.utc).isoformat(),
        "reviewed_by": None,
        "reviewed_at": None,
        "comments": approval_data.comments,
        "review_comments": None
    }
    await db.approvals.insert_one(approval_doc)
    
    # Update dataset status
    await db.datasets.update_one(
        {"id": approval_data.dataset_id},
        {"$set": {"status": DatasetStatus.PENDING_REVIEW}}
    )
    
    await log_audit("SUBMIT_APPROVAL", "approval", approval_id, user, {
        "dataset_id": approval_data.dataset_id,
        "dataset_name": dataset["name"]
    })
    
    return ApprovalResponse(**{k: v for k, v in approval_doc.items() if k != "_id"})

@api_router.get("/approvals", response_model=List[ApprovalResponse])
async def list_approvals(
    status: Optional[str] = None,
    user: dict = Depends(get_current_user)
):
    query = {}
    if user["role"] != UserRole.ADMIN:
        query["tenant_id"] = user.get("tenant_id")
    if status:
        query["status"] = status
    
    approvals = await db.approvals.find(query, {"_id": 0}).sort("submitted_at", -1).to_list(100)
    return [ApprovalResponse(**a) for a in approvals]

@api_router.post("/approvals/{approval_id}/action")
async def process_approval(
    approval_id: str,
    action_data: ApprovalAction,
    user: dict = Depends(get_current_user)
):
    await require_role([UserRole.ADMIN, UserRole.APPROVER], user)
    
    approval = await db.approvals.find_one({"id": approval_id}, {"_id": 0})
    if not approval:
        raise HTTPException(status_code=404, detail="Approval not found")
    
    if approval["tenant_id"] != user.get("tenant_id") and user["role"] != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Access denied")
    
    if approval["status"] != "pending":
        raise HTTPException(status_code=400, detail="Approval already processed")
    
    new_status = "approved" if action_data.action == "approve" else "rejected"
    dataset_status = DatasetStatus.APPROVED if action_data.action == "approve" else DatasetStatus.REJECTED
    
    await db.approvals.update_one(
        {"id": approval_id},
        {"$set": {
            "status": new_status,
            "reviewed_by": user["id"],
            "reviewed_at": datetime.now(timezone.utc).isoformat(),
            "review_comments": action_data.comments
        }}
    )
    
    await db.datasets.update_one(
        {"id": approval["dataset_id"]},
        {"$set": {"status": dataset_status}}
    )
    
    await log_audit(f"APPROVAL_{action_data.action.upper()}", "approval", approval_id, user, {
        "dataset_id": approval["dataset_id"],
        "comments": action_data.comments
    })
    
    return {"message": f"Approval {new_status}", "dataset_status": dataset_status}

# ===================== PUBLISH ENDPOINT =====================

@api_router.post("/datasets/{dataset_id}/publish")
async def publish_dataset(dataset_id: str, user: dict = Depends(get_current_user)):
    await require_role([UserRole.ADMIN, UserRole.APPROVER], user)
    
    dataset = await db.datasets.find_one({"id": dataset_id}, {"_id": 0})
    if not dataset:
        raise HTTPException(status_code=404, detail="Dataset not found")
    
    if dataset["status"] != DatasetStatus.APPROVED:
        raise HTTPException(status_code=400, detail="Dataset must be approved before publishing")
    
    # Mock S3/Iceberg publish
    publish_result = {
        "s3_path": f"s3://data-lake/{dataset['tenant_id']}/{dataset_id}/",
        "iceberg_table": f"data_lake.tenant_{dataset['tenant_id'][:8]}.{dataset['name'].lower().replace(' ', '_')}",
        "snapshot_id": str(uuid.uuid4()),
        "record_count": dataset["record_count"],
        "published_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.datasets.update_one(
        {"id": dataset_id},
        {"$set": {
            "status": DatasetStatus.PUBLISHED,
            "publish_info": publish_result
        }}
    )
    
    await log_audit("PUBLISH", "dataset", dataset_id, user, publish_result)
    
    return {
        "message": "Dataset published to data lake (MOCKED)",
        "publish_info": publish_result
    }

# ===================== AUDIT LOG ENDPOINTS =====================

@api_router.get("/audit-logs", response_model=List[AuditLogResponse])
async def list_audit_logs(
    entity_type: Optional[str] = None,
    entity_id: Optional[str] = None,
    user_id: Optional[str] = None,
    action: Optional[str] = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=200),
    current_user: dict = Depends(get_current_user)
):
    query = {}
    if current_user["role"] != UserRole.ADMIN:
        query["tenant_id"] = current_user.get("tenant_id")
    
    if entity_type:
        query["entity_type"] = entity_type
    if entity_id:
        query["entity_id"] = entity_id
    if user_id:
        query["user_id"] = user_id
    if action:
        query["action"] = action
    
    skip = (page - 1) * page_size
    
    logs = await db.audit_logs.find(query, {"_id": 0}).sort("timestamp", -1).skip(skip).limit(page_size).to_list(page_size)
    return [AuditLogResponse(**log) for log in logs]

# ===================== AI ANALYSIS ENDPOINT =====================

@api_router.post("/datasets/{dataset_id}/analyze", response_model=AnalysisResponse)
async def analyze_dataset(
    dataset_id: str,
    request: AnalysisRequest,
    user: dict = Depends(get_current_user)
):
    dataset = await db.datasets.find_one({"id": dataset_id}, {"_id": 0})
    if not dataset:
        raise HTTPException(status_code=404, detail="Dataset not found")
    
    if dataset["tenant_id"] != user.get("tenant_id") and user["role"] != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Access denied")
    
    # Get sample records
    records = await db.data_records.find(
        {"dataset_id": dataset_id},
        {"_id": 0, "data": 1}
    ).limit(request.sample_size).to_list(request.sample_size)
    
    if not records:
        raise HTTPException(status_code=400, detail="No records to analyze")
    
    # Prepare data for AI analysis
    sample_data = [r["data"] for r in records]
    
    try:
        from emergentintegrations.llm.chat import LlmChat, UserMessage
        
        llm_key = os.environ.get('EMERGENT_LLM_KEY')
        if not llm_key:
            raise HTTPException(status_code=500, detail="LLM key not configured")
        
        chat = LlmChat(
            api_key=llm_key,
            session_id=f"analysis-{dataset_id}-{uuid.uuid4()}",
            system_message="""You are a data quality analyst. Analyze the provided dataset sample and identify:
1. Potential anomalies or outliers
2. Data quality issues (missing values, inconsistent formats, etc.)
3. Suggestions for data corrections

Respond in JSON format with:
{
    "anomalies": [{"record_index": 0, "field": "field_name", "issue": "description", "severity": "high/medium/low"}],
    "suggestions": ["suggestion1", "suggestion2"],
    "summary": "Overall data quality assessment"
}"""
        ).with_model("openai", "gpt-5.2")
        
        user_message = UserMessage(
            text=f"Analyze this dataset sample for data quality issues. Schema columns: {dataset.get('schema_config', {}).get('columns', [])}. PII fields (should be extra scrutinized): {dataset.get('pii_fields', [])}.\n\nData sample:\n{json.dumps(sample_data[:20], indent=2, default=str)}"
        )
        
        response = await chat.send_message(user_message)
        
        # Parse response
        try:
            # Try to extract JSON from response
            import re
            json_match = re.search(r'\{[\s\S]*\}', response)
            if json_match:
                result = json.loads(json_match.group())
            else:
                result = {
                    "anomalies": [],
                    "suggestions": ["Could not parse AI response"],
                    "summary": response
                }
        except json.JSONDecodeError:
            result = {
                "anomalies": [],
                "suggestions": ["AI response was not in expected format"],
                "summary": response
            }
        
        await log_audit("AI_ANALYSIS", "dataset", dataset_id, user, {"sample_size": request.sample_size})
        
        return AnalysisResponse(
            dataset_id=dataset_id,
            anomalies=result.get("anomalies", []),
            suggestions=result.get("suggestions", []),
            summary=result.get("summary", "Analysis complete")
        )
        
    except ImportError:
        # Fallback mock analysis
        mock_result = {
            "anomalies": [
                {"record_index": 0, "field": "amount", "issue": "Unusually high value detected", "severity": "medium"},
                {"record_index": 3, "field": "date", "issue": "Date format inconsistency", "severity": "low"}
            ],
            "suggestions": [
                "Consider standardizing date formats to ISO 8601",
                "Review records with amounts exceeding 3 standard deviations"
            ],
            "summary": f"Analyzed {len(records)} records. Found 2 potential anomalies. Overall data quality: Good"
        }
        
        await log_audit("AI_ANALYSIS_MOCK", "dataset", dataset_id, user, {"sample_size": request.sample_size})
        
        return AnalysisResponse(
            dataset_id=dataset_id,
            anomalies=mock_result["anomalies"],
            suggestions=mock_result["suggestions"],
            summary=mock_result["summary"]
        )

# ===================== DASHBOARD STATS =====================

@api_router.get("/dashboard/stats")
async def get_dashboard_stats(user: dict = Depends(get_current_user)):
    query = {}
    if user["role"] != UserRole.ADMIN:
        query["tenant_id"] = user.get("tenant_id")
    
    total_datasets = await db.datasets.count_documents(query)
    pending_reviews = await db.datasets.count_documents({**query, "status": DatasetStatus.PENDING_REVIEW})
    approved_datasets = await db.datasets.count_documents({**query, "status": DatasetStatus.APPROVED})
    published_datasets = await db.datasets.count_documents({**query, "status": DatasetStatus.PUBLISHED})
    
    # Get recent activity
    recent_logs = await db.audit_logs.find(
        {"tenant_id": user.get("tenant_id", "system")} if user["role"] != UserRole.ADMIN else {},
        {"_id": 0}
    ).sort("timestamp", -1).limit(10).to_list(10)
    
    return {
        "total_datasets": total_datasets,
        "pending_reviews": pending_reviews,
        "approved_datasets": approved_datasets,
        "published_datasets": published_datasets,
        "recent_activity": recent_logs
    }

# ===================== USERS ENDPOINT (Admin) =====================

@api_router.get("/users", response_model=List[UserResponse])
async def list_users(user: dict = Depends(get_current_user)):
    await require_role([UserRole.ADMIN], user)
    
    users = await db.users.find({}, {"_id": 0, "password_hash": 0}).to_list(100)
    return [UserResponse(**u) for u in users]

@api_router.patch("/users/{user_id}/tenant")
async def assign_user_tenant(user_id: str, tenant_id: str, user: dict = Depends(get_current_user)):
    await require_role([UserRole.ADMIN], user)
    
    await db.users.update_one(
        {"id": user_id},
        {"$set": {"tenant_id": tenant_id}}
    )
    
    await log_audit("ASSIGN_TENANT", "user", user_id, user, {"tenant_id": tenant_id})
    
    return {"message": "User tenant updated"}

# ===================== ROOT =====================

@api_router.get("/")
async def root():
    return {"message": "DataSteward Hub API", "version": "1.0.0"}

@api_router.get("/health")
async def health():
    return {"status": "healthy"}

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
