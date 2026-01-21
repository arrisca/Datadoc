import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
import { toast } from 'sonner';
import {
  CheckCircle2,
  XCircle,
  Eye,
  Clock,
  Loader2,
  FileSearch
} from 'lucide-react';

const API_URL = process.env.REACT_APP_BACKEND_URL;

export const ApprovalsPage = () => {
  const navigate = useNavigate();
  const { hasRole } = useAuth();
  const [approvals, setApprovals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('pending');
  
  // Action dialog state
  const [actionDialogOpen, setActionDialogOpen] = useState(false);
  const [selectedApproval, setSelectedApproval] = useState(null);
  const [actionType, setActionType] = useState(null);
  const [actionComments, setActionComments] = useState('');
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    fetchApprovals();
  }, [statusFilter]);

  const fetchApprovals = async () => {
    try {
      const params = statusFilter !== 'all' ? `?status=${statusFilter}` : '';
      const response = await axios.get(`${API_URL}/api/approvals${params}`);
      setApprovals(response.data);
    } catch (error) {
      toast.error('Failed to fetch approvals');
    } finally {
      setLoading(false);
    }
  };

  const handleAction = (approval, action) => {
    setSelectedApproval(approval);
    setActionType(action);
    setActionComments('');
    setActionDialogOpen(true);
  };

  const processAction = async () => {
    if (!selectedApproval || !actionType) return;

    setProcessing(true);
    try {
      await axios.post(`${API_URL}/api/approvals/${selectedApproval.id}/action`, {
        action: actionType,
        comments: actionComments
      });
      
      toast.success(`Dataset ${actionType === 'approve' ? 'approved' : 'rejected'}`);
      setActionDialogOpen(false);
      fetchApprovals();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'Action failed');
    } finally {
      setProcessing(false);
    }
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const canProcess = hasRole(['admin', 'approver']);

  return (
    <div className="space-y-6 animate-fade-in" data-testid="approvals-page">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-heading font-bold tracking-tight">Approval Queue</h1>
          <p className="text-muted-foreground">
            Review and approve dataset submissions
          </p>
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-48" data-testid="approval-status-filter">
            <SelectValue placeholder="Filter by status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Approvals</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="approved">Approved</SelectItem>
            <SelectItem value="rejected">Rejected</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Approvals List */}
      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : approvals.length === 0 ? (
            <div className="text-center py-12">
              <Clock className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
              <h3 className="font-heading font-semibold text-lg mb-1">No approvals found</h3>
              <p className="text-muted-foreground">
                {statusFilter === 'pending'
                  ? 'No datasets pending approval'
                  : 'No approvals match your filter'}
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Dataset</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Submitted By</TableHead>
                  <TableHead>Submitted</TableHead>
                  <TableHead>Comments</TableHead>
                  <TableHead className="w-[150px]">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {approvals.map((approval) => (
                  <TableRow key={approval.id} data-testid={`approval-row-${approval.id}`}>
                    <TableCell>
                      <button
                        onClick={() => navigate(`/datasets/${approval.dataset_id}`)}
                        className="font-medium hover:underline text-left"
                      >
                        {approval.dataset_name}
                      </button>
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={approval.status} />
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {approval.submitted_by.slice(0, 8)}...
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {formatDate(approval.submitted_at)}
                    </TableCell>
                    <TableCell className="text-sm max-w-[200px] truncate">
                      {approval.comments || '-'}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => navigate(`/datasets/${approval.dataset_id}`)}
                          data-testid={`view-dataset-${approval.id}`}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        {canProcess && approval.status === 'pending' && (
                          <>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleAction(approval, 'approve')}
                              className="text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50"
                              data-testid={`approve-btn-${approval.id}`}
                            >
                              <CheckCircle2 className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleAction(approval, 'reject')}
                              className="text-red-600 hover:text-red-700 hover:bg-red-50"
                              data-testid={`reject-btn-${approval.id}`}
                            >
                              <XCircle className="h-4 w-4" />
                            </Button>
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Action Dialog */}
      <Dialog open={actionDialogOpen} onOpenChange={setActionDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {actionType === 'approve' ? 'Approve Dataset' : 'Reject Dataset'}
            </DialogTitle>
            <DialogDescription>
              {actionType === 'approve'
                ? 'Approving will allow the dataset to be published to the data lake.'
                : 'Rejecting will return the dataset to the submitter for further edits.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <p className="text-sm font-medium mb-1">Dataset</p>
              <p className="text-sm text-muted-foreground">{selectedApproval?.dataset_name}</p>
            </div>
            {selectedApproval?.comments && (
              <div>
                <p className="text-sm font-medium mb-1">Submitter Comments</p>
                <p className="text-sm text-muted-foreground">{selectedApproval.comments}</p>
              </div>
            )}
            <div>
              <p className="text-sm font-medium mb-1">Your Comments</p>
              <Textarea
                placeholder={actionType === 'reject' ? 'Explain why this is being rejected...' : 'Add any comments (optional)'}
                value={actionComments}
                onChange={(e) => setActionComments(e.target.value)}
                rows={3}
                data-testid="action-comments-input"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setActionDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={processAction}
              disabled={processing}
              variant={actionType === 'approve' ? 'default' : 'destructive'}
              data-testid="confirm-action-btn"
            >
              {processing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {actionType === 'approve' ? 'Approve' : 'Reject'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
