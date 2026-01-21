import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
import { toast } from 'sonner';
import {
  Search,
  History,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Filter
} from 'lucide-react';

const API_URL = process.env.REACT_APP_BACKEND_URL;

const actionColors = {
  CREATE: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-900/20',
  UPLOAD: 'text-blue-600 bg-blue-50 dark:bg-blue-900/20',
  UPDATE_FIELD: 'text-amber-600 bg-amber-50 dark:bg-amber-900/20',
  DELETE: 'text-red-600 bg-red-50 dark:bg-red-900/20',
  SUBMIT_APPROVAL: 'text-purple-600 bg-purple-50 dark:bg-purple-900/20',
  APPROVAL_APPROVE: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-900/20',
  APPROVAL_REJECT: 'text-red-600 bg-red-50 dark:bg-red-900/20',
  PUBLISH: 'text-indigo-600 bg-indigo-50 dark:bg-indigo-900/20',
  AI_ANALYSIS: 'text-violet-600 bg-violet-50 dark:bg-violet-900/20',
  AI_ANALYSIS_MOCK: 'text-violet-600 bg-violet-50 dark:bg-violet-900/20',
};

export const AuditLogsPage = () => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [entityTypeFilter, setEntityTypeFilter] = useState('all');
  const [actionFilter, setActionFilter] = useState('all');

  useEffect(() => {
    fetchLogs();
  }, [page, entityTypeFilter, actionFilter]);

  const fetchLogs = async () => {
    setLoading(true);
    try {
      let params = `?page=${page}&page_size=50`;
      if (entityTypeFilter !== 'all') params += `&entity_type=${entityTypeFilter}`;
      if (actionFilter !== 'all') params += `&action=${actionFilter}`;
      
      const response = await axios.get(`${API_URL}/api/audit-logs${params}`);
      setLogs(response.data);
    } catch (error) {
      toast.error('Failed to fetch audit logs');
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  };

  const formatAction = (action) => {
    return action.replace(/_/g, ' ');
  };

  const filteredLogs = logs.filter(log => 
    log.user_email.toLowerCase().includes(searchQuery.toLowerCase()) ||
    log.entity_id.toLowerCase().includes(searchQuery.toLowerCase()) ||
    log.action.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-6 animate-fade-in" data-testid="audit-logs-page">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-heading font-bold tracking-tight">Audit Logs</h1>
        <p className="text-muted-foreground">
          Complete history of all actions and changes
        </p>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-col md:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by user, entity ID, or action..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
                data-testid="audit-search-input"
              />
            </div>
            <Select value={entityTypeFilter} onValueChange={setEntityTypeFilter}>
              <SelectTrigger className="w-full md:w-40" data-testid="entity-type-filter">
                <SelectValue placeholder="Entity type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Entities</SelectItem>
                <SelectItem value="dataset">Dataset</SelectItem>
                <SelectItem value="data_record">Data Record</SelectItem>
                <SelectItem value="approval">Approval</SelectItem>
                <SelectItem value="tenant">Tenant</SelectItem>
                <SelectItem value="user">User</SelectItem>
              </SelectContent>
            </Select>
            <Select value={actionFilter} onValueChange={setActionFilter}>
              <SelectTrigger className="w-full md:w-40" data-testid="action-filter">
                <SelectValue placeholder="Action" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Actions</SelectItem>
                <SelectItem value="CREATE">Create</SelectItem>
                <SelectItem value="UPLOAD">Upload</SelectItem>
                <SelectItem value="UPDATE_FIELD">Update Field</SelectItem>
                <SelectItem value="DELETE">Delete</SelectItem>
                <SelectItem value="SUBMIT_APPROVAL">Submit Approval</SelectItem>
                <SelectItem value="APPROVAL_APPROVE">Approve</SelectItem>
                <SelectItem value="APPROVAL_REJECT">Reject</SelectItem>
                <SelectItem value="PUBLISH">Publish</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Logs Table */}
      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="text-center py-12">
              <History className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
              <h3 className="font-heading font-semibold text-lg mb-1">No logs found</h3>
              <p className="text-muted-foreground">
                {searchQuery || entityTypeFilter !== 'all' || actionFilter !== 'all'
                  ? 'Try adjusting your filters'
                  : 'No activity has been recorded yet'}
              </p>
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Timestamp</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Entity</TableHead>
                    <TableHead>User</TableHead>
                    <TableHead>Details</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredLogs.map((log) => (
                    <TableRow key={log.id} data-testid={`audit-row-${log.id}`}>
                      <TableCell className="font-mono text-xs whitespace-nowrap">
                        {formatDate(log.timestamp)}
                      </TableCell>
                      <TableCell>
                        <span className={`inline-flex px-2 py-1 rounded text-xs font-medium ${actionColors[log.action] || 'text-gray-600 bg-gray-50'}`}>
                          {formatAction(log.action)}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div>
                          <span className="capitalize text-sm">{log.entity_type}</span>
                          <p className="font-mono text-xs text-muted-foreground">
                            {log.entity_id.slice(0, 12)}...
                          </p>
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {log.user_email}
                      </TableCell>
                      <TableCell className="max-w-[300px]">
                        {log.details ? (
                          <pre className="text-xs font-mono text-muted-foreground whitespace-pre-wrap overflow-hidden">
                            {JSON.stringify(log.details, null, 0).slice(0, 100)}
                            {JSON.stringify(log.details).length > 100 && '...'}
                          </pre>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              {/* Pagination */}
              <div className="flex items-center justify-between p-4 border-t">
                <p className="text-sm text-muted-foreground">
                  Showing {filteredLogs.length} logs
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                    disabled={page === 1}
                    data-testid="audit-prev-page"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span className="text-sm">Page {page}</span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage(p => p + 1)}
                    disabled={filteredLogs.length < 50}
                    data-testid="audit-next-page"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
