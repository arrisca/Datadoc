import React, { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { Progress } from '../components/ui/progress';
import { toast } from 'sonner';
import {
  Upload,
  FileUp,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Database,
  Shield
} from 'lucide-react';

const API_URL = process.env.REACT_APP_BACKEND_URL;

export const UploadPage = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  
  // Step 1: Dataset info
  const [datasetName, setDatasetName] = useState('');
  const [datasetDescription, setDatasetDescription] = useState('');
  
  // Step 2: File upload
  const [file, setFile] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  
  // Step 3: PII fields
  const [piiFields, setPiiFields] = useState('');
  
  // Result
  const [createdDataset, setCreatedDataset] = useState(null);

  const handleDrag = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  }, []);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const droppedFile = e.dataTransfer.files[0];
      if (droppedFile.type === 'text/csv' || droppedFile.name.endsWith('.csv')) {
        setFile(droppedFile);
      } else {
        toast.error('Please upload a CSV file');
      }
    }
  }, []);

  const handleFileSelect = (e) => {
    if (e.target.files && e.target.files[0]) {
      const selectedFile = e.target.files[0];
      if (selectedFile.type === 'text/csv' || selectedFile.name.endsWith('.csv')) {
        setFile(selectedFile);
      } else {
        toast.error('Please upload a CSV file');
      }
    }
  };

  const handleCreateDataset = async () => {
    if (!user?.tenant_id) {
      toast.error('You must be assigned to a tenant to create datasets');
      return;
    }

    setLoading(true);
    try {
      const response = await axios.post(`${API_URL}/api/datasets`, {
        name: datasetName,
        description: datasetDescription,
      });
      setCreatedDataset(response.data);
      setStep(2);
      toast.success('Dataset created successfully');
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Failed to create dataset');
    } finally {
      setLoading(false);
    }
  };

  const handleUploadFile = async () => {
    if (!file || !createdDataset) return;

    setLoading(true);
    setUploadProgress(0);

    try {
      const formData = new FormData();
      formData.append('file', file);

      await axios.post(
        `${API_URL}/api/datasets/${createdDataset.id}/upload?pii_fields=${encodeURIComponent(piiFields)}`,
        formData,
        {
          headers: {
            'Content-Type': 'multipart/form-data',
          },
          onUploadProgress: (progressEvent) => {
            const progress = Math.round((progressEvent.loaded * 100) / progressEvent.total);
            setUploadProgress(progress);
          },
        }
      );

      setStep(3);
      toast.success('File uploaded successfully');
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Failed to upload file');
    } finally {
      setLoading(false);
    }
  };

  const formatFileSize = (bytes) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  if (!user?.tenant_id) {
    return (
      <div className="max-w-2xl mx-auto">
        <Card className="border-amber-200 bg-amber-50 dark:bg-amber-900/10 dark:border-amber-800">
          <CardContent className="p-6">
            <div className="flex items-start gap-4">
              <AlertCircle className="h-6 w-6 text-amber-600 mt-1" />
              <div>
                <h3 className="font-heading font-semibold text-lg text-amber-800 dark:text-amber-400">
                  Tenant Required
                </h3>
                <p className="text-amber-700 dark:text-amber-500 mt-1">
                  You need to be assigned to a tenant before you can upload datasets. 
                  Please contact an administrator.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6 animate-fade-in" data-testid="upload-page">
      {/* Progress Steps */}
      <div className="flex items-center justify-center gap-4">
        {[1, 2, 3].map((s) => (
          <div key={s} className="flex items-center">
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium transition-colors ${
                step >= s
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted text-muted-foreground'
              }`}
            >
              {step > s ? <CheckCircle2 className="h-4 w-4" /> : s}
            </div>
            {s < 3 && (
              <div
                className={`w-16 h-1 mx-2 rounded ${
                  step > s ? 'bg-primary' : 'bg-muted'
                }`}
              />
            )}
          </div>
        ))}
      </div>

      {/* Step 1: Dataset Info */}
      {step === 1 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 font-heading">
              <Database className="h-5 w-5" />
              Create Dataset
            </CardTitle>
            <CardDescription>
              Provide basic information about your dataset
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="dataset-name">Dataset Name</Label>
              <Input
                id="dataset-name"
                placeholder="e.g., Customer Transactions Q4 2024"
                value={datasetName}
                onChange={(e) => setDatasetName(e.target.value)}
                data-testid="dataset-name-input"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="dataset-description">Description (Optional)</Label>
              <Textarea
                id="dataset-description"
                placeholder="Brief description of the dataset contents and purpose..."
                value={datasetDescription}
                onChange={(e) => setDatasetDescription(e.target.value)}
                rows={3}
                data-testid="dataset-description-input"
              />
            </div>
            <div className="flex justify-end">
              <Button
                onClick={handleCreateDataset}
                disabled={!datasetName.trim() || loading}
                data-testid="create-dataset-btn"
              >
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Continue
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 2: File Upload */}
      {step === 2 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 font-heading">
              <FileUp className="h-5 w-5" />
              Upload Data File
            </CardTitle>
            <CardDescription>
              Upload a CSV file to populate your dataset
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* PII Fields */}
            <div className="space-y-2">
              <Label htmlFor="pii-fields" className="flex items-center gap-2">
                <Shield className="h-4 w-4" />
                PII Fields (comma-separated)
              </Label>
              <Input
                id="pii-fields"
                placeholder="e.g., email, ssn, phone_number, account_number"
                value={piiFields}
                onChange={(e) => setPiiFields(e.target.value)}
                data-testid="pii-fields-input"
              />
              <p className="text-xs text-muted-foreground">
                Mark sensitive columns that should be masked for unauthorized users
              </p>
            </div>

            {/* Drop Zone */}
            <div
              className={`relative border-2 border-dashed rounded-lg p-8 transition-colors ${
                dragActive
                  ? 'border-primary bg-primary/5'
                  : 'border-muted-foreground/25 hover:border-muted-foreground/50'
              }`}
              onDragEnter={handleDrag}
              onDragLeave={handleDrag}
              onDragOver={handleDrag}
              onDrop={handleDrop}
            >
              <input
                type="file"
                accept=".csv"
                onChange={handleFileSelect}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                data-testid="file-input"
              />
              
              <div className="text-center">
                {file ? (
                  <div className="space-y-2">
                    <CheckCircle2 className="h-10 w-10 mx-auto text-emerald-600" />
                    <div>
                      <p className="font-medium">{file.name}</p>
                      <p className="text-sm text-muted-foreground">
                        {formatFileSize(file.size)}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={(e) => {
                        e.preventDefault();
                        setFile(null);
                      }}
                      data-testid="remove-file-btn"
                    >
                      <X className="h-4 w-4 mr-1" />
                      Remove
                    </Button>
                  </div>
                ) : (
                  <>
                    <Upload className="h-10 w-10 mx-auto text-muted-foreground mb-3" />
                    <p className="font-medium">Drop your CSV file here</p>
                    <p className="text-sm text-muted-foreground mt-1">
                      or click to browse
                    </p>
                  </>
                )}
              </div>
            </div>

            {/* Upload Progress */}
            {loading && (
              <div className="space-y-2">
                <Progress value={uploadProgress} />
                <p className="text-sm text-center text-muted-foreground">
                  Uploading... {uploadProgress}%
                </p>
              </div>
            )}

            <div className="flex justify-between">
              <Button variant="outline" onClick={() => setStep(1)}>
                Back
              </Button>
              <Button
                onClick={handleUploadFile}
                disabled={!file || loading}
                data-testid="upload-file-btn"
              >
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Upload File
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 3: Success */}
      {step === 3 && (
        <Card>
          <CardContent className="p-8 text-center">
            <CheckCircle2 className="h-16 w-16 mx-auto text-emerald-600 mb-4" />
            <h2 className="text-2xl font-heading font-bold mb-2">
              Dataset Created Successfully!
            </h2>
            <p className="text-muted-foreground mb-6">
              Your data has been uploaded and is ready for review.
            </p>
            <div className="flex justify-center gap-4">
              <Button
                variant="outline"
                onClick={() => {
                  setStep(1);
                  setDatasetName('');
                  setDatasetDescription('');
                  setFile(null);
                  setPiiFields('');
                  setCreatedDataset(null);
                }}
                data-testid="upload-another-btn"
              >
                Upload Another
              </Button>
              <Button
                onClick={() => navigate(`/datasets/${createdDataset.id}`)}
                data-testid="review-dataset-btn"
              >
                Review Dataset
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};
