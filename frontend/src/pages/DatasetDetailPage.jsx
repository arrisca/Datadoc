import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { StatusBadge } from '../components/StatusBadge';
import { Textarea } from '../components/ui/textarea';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '../components/ui/alert-dialog';
import { toast } from 'sonner';
import {
  ArrowLeft,
  Edit2,
  Save,
  X,
  Send,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Shield,
  AlertTriangle,
  Upload as UploadIcon
} from 'lucide-react';

const API_URL = process.env.REACT_APP_BACKEND_URL;

export const DatasetDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { hasRole } = useAuth();
  
  const [dataset, setDataset] = useState(null);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  
  // Edit state
  const [editingRecord, setEditingRecord] = useState(null);
  const [editValues, setEditValues] = useState({});
  const [saving, setSaving] = useState(false);
  
  // Submit for approval state
  const [submitDialogOpen, setSubmitDialogOpen] = useState(false);
  const [submitComments, setSubmitComments] = useState('');
  const [submitting, setSubmitting] = useState(false);
  
  // AI Analysis state
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState(null);
  const [analysisDialogOpen, setAnalysisDialogOpen] = useState(false);
  
  // Publish state
  const [publishDialogOpen, setPublishDialogOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);

  useEffect(() => {
    fetchDataset();
  }, [id]);

  useEffect(() => {
    if (dataset) {
      fetchRecords();
    }
  }, [dataset, page]);

  const fetchDataset = async () => {
    try {
      const response = await axios.get(`${API_URL}/api/datasets/${id}`);
      setDataset(response.data);
    } catch (error) {
      toast.error('Failed to load dataset');
      navigate('/datasets');
    } finally {
      setLoading(false);
    }
  };

  const fetchRecords = async () => {
    try {
      const response = await axios.get(
        `${API_URL}/api/datasets/${id}/records?page=${page}&page_size=20`
      );
      setRecords(response.data.records);
      setTotalPages(response.data.total_pages);
      setTotal(response.data.total);
    } catch (error) {
      toast.error('Failed to load records');
    }
  };

  const handleEdit = (record) => {
    setEditingRecord(record.id);
    setEditValues(record.data);
  };

  const handleSave = async (recordId) => {
    setSaving(true);
    try {
      const originalRecord = records.find(r => r.id === recordId);
      const changedFields = {};
      
      Object.keys(editValues).forEach(key => {
        if (editValues[key] !== originalRecord.data[key]) {
          changedFields[key] = editValues[key];
        }
      });
      
      if (Object.keys(changedFields).length > 0) {
        await axios.patch(`${API_URL}/api/datasets/${id}/records/${recordId}`, {
          field_updates: changedFields
        });
        toast.success('Record updated');
        fetchRecords();
      }
      
      setEditingRecord(null);
      setEditValues({});
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Failed to save changes');
    } finally {
      setSaving(false);
    }
  };

  const handleCancelEdit = () => {
    setEditingRecord(null);
    setEditValues({});
  };

  const handleSubmitForApproval = async () => {
    setSubmitting(true);
    try {
      await axios.post(`${API_URL}/api/approvals`, {
        dataset_id: id,
        comments: submitComments
      });
      toast.success('Dataset submitted for approval');
      setSubmitDialogOpen(false);
      setSubmitComments('');
      fetchDataset();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Failed to submit for approval');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAnalyze = async () => {
    setAnalyzing(true);
    try {
      const response = await axios.post(`${API_URL}/api/datasets/${id}/analyze`, {
        sample_size: 100
      });
      setAnalysisResult(response.data);
      setAnalysisDialogOpen(true);
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Analysis failed');
    } finally {
      setAnalyzing(false);
    }
  };

  const handlePublish = async () => {
    setPublishing(true);
    try {
      const response = await axios.post(`${API_URL}/api/datasets/${id}/publish`);
      toast.success('Dataset published to data lake');
      setPublishDialogOpen(false);
      fetchDataset();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Failed to publish');
    } finally {
      setPublishing(false);
    }
  };

  const columns = dataset?.schema_config?.columns || [];
  const piiFields = dataset?.pii_fields || [];
  const isEditable = ['draft', 'rejected'].includes(dataset?.status);
  const canSubmit = ['draft', 'rejected'].includes(dataset?.status) && hasRole(['admin', 'data_steward']);
  const canPublish = dataset?.status === 'approved' && hasRole(['admin', 'approver']);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in" data-testid="dataset-detail-page">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-4">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => navigate('/datasets')}
            data-testid="back-btn"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-2xl font-heading font-bold tracking-tight">
              {dataset?.name}
            </h1>
            <div className="flex items-center gap-3 mt-1">
              <StatusBadge status={dataset?.status} />
              <span className="text-sm text-muted-foreground">
                {total.toLocaleString()} records
              </span>
              {piiFields.length > 0 && (
                <span className="flex items-center gap-1 text-sm text-amber-600">
                  <Shield className="h-3.5 w-3.5" />
                  {piiFields.length} PII fields
                </span>
              )}
            </div>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={handleAnalyze}
            disabled={analyzing || records.length === 0}
            data-testid="analyze-btn"
          >
            {analyzing ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="mr-2 h-4 w-4" />
            )}
            AI Analysis
          </Button>
          
          {canSubmit && (
            <Button onClick={() => setSubmitDialogOpen(true)} data-testid="submit-approval-btn">
              <Send className="mr-2 h-4 w-4" />
              Submit for Approval
            </Button>
          )}
          
          {canPublish && (
            <Button onClick={() => setPublishDialogOpen(true)} data-testid="publish-btn">
              <UploadIcon className="mr-2 h-4 w-4" />
              Publish to Data Lake
            </Button>
          )}
        </div>
      </div>

      {/* Description */}
      {dataset?.description && (
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-muted-foreground">{dataset.description}</p>
          </CardContent>
        </Card>
      )}

      {/* Data Table */}
      <Card>
        <CardHeader className="pb-0">
          <CardTitle className="text-lg font-heading">Data Records</CardTitle>
          <CardDescription>
            {isEditable ? 'Click on a row to edit values' : 'Viewing records (read-only)'}
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0 mt-4">
          {records.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              No records found
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[60px]">#</TableHead>
                      {columns.map((col) => (
                        <TableHead key={col}>
                          <div className="flex items-center gap-1">
                            {col}
                            {piiFields.includes(col) && (
                              <Shield className="h-3 w-3 text-amber-500" />
                            )}
                          </div>
                        </TableHead>
                      ))}
                      {isEditable && <TableHead className="w-[100px]">Actions</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {records.map((record, idx) => (
                      <TableRow
                        key={record.id}
                        className={record.is_modified ? 'bg-amber-50 dark:bg-amber-900/10' : ''}
                        data-testid={`record-row-${record.id}`}
                      >
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {(page - 1) * 20 + idx + 1}
                        </TableCell>
                        {columns.map((col) => (
                          <TableCell key={col} className="font-mono text-xs">
                            {editingRecord === record.id ? (
                              <Input
                                value={editValues[col] ?? ''}
                                onChange={(e) =>
                                  setEditValues({ ...editValues, [col]: e.target.value })
                                }
                                className="h-8 text-xs font-mono"
                                data-testid={`edit-input-${col}`}
                              />
                            ) : (
                              <span className={record.is_modified && record.data[col] !== record.original_data[col] ? 'text-amber-600 font-medium' : ''}>
                                {record.data[col] ?? '-'}
                              </span>
                            )}
                          </TableCell>
                        ))}
                        {isEditable && (
                          <TableCell>
                            {editingRecord === record.id ? (
                              <div className="flex items-center gap-1">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => handleSave(record.id)}
                                  disabled={saving}
                                  data-testid="save-edit-btn"
                                >
                                  {saving ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                  ) : (
                                    <Save className="h-4 w-4 text-emerald-600" />
                                  )}
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={handleCancelEdit}
                                  data-testid="cancel-edit-btn"
                                >
                                  <X className="h-4 w-4" />
                                </Button>
                              </div>
                            ) : (
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => handleEdit(record)}
                                data-testid={`edit-btn-${record.id}`}
                              >
                                <Edit2 className="h-4 w-4" />
                              </Button>
                            )}
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {/* Pagination */}
              <div className="flex items-center justify-between p-4 border-t">
                <p className="text-sm text-muted-foreground">
                  Showing {(page - 1) * 20 + 1} - {Math.min(page * 20, total)} of {total}
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                    disabled={page === 1}
                    data-testid="prev-page-btn"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span className="text-sm">
                    Page {page} of {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                    disabled={page === totalPages}
                    data-testid="next-page-btn"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Submit for Approval Dialog */}
      <Dialog open={submitDialogOpen} onOpenChange={setSubmitDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Submit for Approval</DialogTitle>
            <DialogDescription>
              Once submitted, the dataset will be locked for editing until approved or rejected.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <Textarea
              placeholder="Add comments for the approver (optional)"
              value={submitComments}
              onChange={(e) => setSubmitComments(e.target.value)}
              rows={3}
              data-testid="submit-comments-input"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSubmitDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSubmitForApproval} disabled={submitting} data-testid="confirm-submit-btn">
              {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Submit
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* AI Analysis Dialog */}
      <Dialog open={analysisDialogOpen} onOpenChange={setAnalysisDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-purple-500" />
              AI Analysis Results
            </DialogTitle>
          </DialogHeader>
          {analysisResult && (
            <div className="space-y-4 py-4">
              <div>
                <h4 className="font-medium mb-2">Summary</h4>
                <p className="text-sm text-muted-foreground">{analysisResult.summary}</p>
              </div>
              
              {analysisResult.anomalies?.length > 0 && (
                <div>
                  <h4 className="font-medium mb-2 flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-amber-500" />
                    Detected Anomalies
                  </h4>
                  <div className="space-y-2">
                    {analysisResult.anomalies.map((anomaly, idx) => (
                      <div key={idx} className="p-3 bg-muted rounded-md text-sm">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-mono text-xs bg-background px-1 rounded">
                            Row {anomaly.record_index + 1}
                          </span>
                          <span className="font-medium">{anomaly.field}</span>
                          <StatusBadge status={anomaly.severity === 'high' ? 'error' : anomaly.severity === 'medium' ? 'warning' : 'neutral'} />
                        </div>
                        <p className="text-muted-foreground">{anomaly.issue}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              
              {analysisResult.suggestions?.length > 0 && (
                <div>
                  <h4 className="font-medium mb-2">Suggestions</h4>
                  <ul className="list-disc list-inside space-y-1">
                    {analysisResult.suggestions.map((suggestion, idx) => (
                      <li key={idx} className="text-sm text-muted-foreground">{suggestion}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button onClick={() => setAnalysisDialogOpen(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Publish Dialog */}
      <AlertDialog open={publishDialogOpen} onOpenChange={setPublishDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Publish to Data Lake</AlertDialogTitle>
            <AlertDialogDescription>
              This will publish the dataset to the enterprise data lake (S3/Iceberg). 
              The data will be available for downstream analytics and reporting.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handlePublish} disabled={publishing} data-testid="confirm-publish-btn">
              {publishing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Publish
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
