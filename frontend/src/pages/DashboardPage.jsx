import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { StatusBadge } from '../components/StatusBadge';
import {
  Database,
  Clock,
  CheckCircle2,
  Upload,
  ArrowRight,
  FileSearch,
  Activity
} from 'lucide-react';

const API_URL = process.env.REACT_APP_BACKEND_URL;

export const DashboardPage = () => {
  const { user, hasRole } = useAuth();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchStats();
  }, []);

  const fetchStats = async () => {
    try {
      const response = await axios.get(`${API_URL}/api/dashboard/stats`);
      setStats(response.data);
    } catch (error) {
      console.error('Failed to fetch stats:', error);
    } finally {
      setLoading(false);
    }
  };

  const statCards = [
    {
      title: 'Total Datasets',
      value: stats?.total_datasets || 0,
      icon: Database,
      color: 'text-blue-600',
      bgColor: 'bg-blue-100 dark:bg-blue-900/30',
    },
    {
      title: 'Pending Review',
      value: stats?.pending_reviews || 0,
      icon: Clock,
      color: 'text-amber-600',
      bgColor: 'bg-amber-100 dark:bg-amber-900/30',
    },
    {
      title: 'Approved',
      value: stats?.approved_datasets || 0,
      icon: CheckCircle2,
      color: 'text-emerald-600',
      bgColor: 'bg-emerald-100 dark:bg-emerald-900/30',
    },
    {
      title: 'Published',
      value: stats?.published_datasets || 0,
      icon: Upload,
      color: 'text-purple-600',
      bgColor: 'bg-purple-100 dark:bg-purple-900/30',
    },
  ];

  const formatTimeAgo = (timestamp) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diff = Math.floor((now - date) / 1000);
    
    if (diff < 60) return 'Just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
  };

  const getActionLabel = (action) => {
    const labels = {
      CREATE: 'Created',
      UPLOAD: 'Uploaded data',
      UPDATE_FIELD: 'Updated field',
      SUBMIT_APPROVAL: 'Submitted for approval',
      APPROVAL_APPROVE: 'Approved',
      APPROVAL_REJECT: 'Rejected',
      PUBLISH: 'Published',
      DELETE: 'Deleted',
      AI_ANALYSIS: 'AI Analysis',
    };
    return labels[action] || action;
  };

  return (
    <div className="space-y-6 animate-fade-in" data-testid="dashboard-page">
      {/* Welcome Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-heading font-bold tracking-tight">
            Welcome back, {user?.name?.split(' ')[0]}
          </h1>
          <p className="text-muted-foreground">
            Here's an overview of your data management activities
          </p>
        </div>
        {hasRole(['admin', 'data_steward']) && (
          <Link to="/upload">
            <Button data-testid="upload-data-btn">
              <Upload className="mr-2 h-4 w-4" />
              Upload Data
            </Button>
          </Link>
        )}
      </div>

      {/* Stats Grid */}
      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((stat, index) => {
          const Icon = stat.icon;
          return (
            <Card key={index} data-testid={`stat-card-${index}`}>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">{stat.title}</p>
                    <p className="text-3xl font-heading font-bold mt-1">
                      {loading ? '-' : stat.value}
                    </p>
                  </div>
                  <div className={`p-3 rounded-full ${stat.bgColor}`}>
                    <Icon className={`h-6 w-6 ${stat.color}`} />
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Main Content Grid */}
      <div className="grid gap-6 grid-cols-1 lg:grid-cols-3">
        {/* Recent Activity */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-lg font-heading flex items-center gap-2">
              <Activity className="h-5 w-5" />
              Recent Activity
            </CardTitle>
            <Link to="/audit-logs">
              <Button variant="ghost" size="sm" data-testid="view-all-activity-btn">
                View All
                <ArrowRight className="ml-1 h-4 w-4" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-16 bg-muted animate-pulse rounded-md" />
                ))}
              </div>
            ) : stats?.recent_activity?.length > 0 ? (
              <div className="space-y-1">
                {stats.recent_activity.slice(0, 8).map((log, index) => (
                  <div
                    key={log.id || index}
                    className="flex items-center justify-between py-3 border-b last:border-0"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">
                        {getActionLabel(log.action)}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {log.entity_type}: {log.entity_id.slice(0, 8)}...
                      </p>
                    </div>
                    <div className="text-right ml-4">
                      <p className="text-xs text-muted-foreground">
                        {formatTimeAgo(log.timestamp)}
                      </p>
                      <p className="text-xs text-muted-foreground truncate max-w-[100px]">
                        {log.user_email}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                <Activity className="h-10 w-10 mx-auto mb-2 opacity-50" />
                <p>No recent activity</p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Quick Actions */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-lg font-heading">Quick Actions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {hasRole(['admin', 'data_steward']) && (
              <Link to="/upload" className="block">
                <Button variant="outline" className="w-full justify-start" data-testid="quick-upload-btn">
                  <Upload className="mr-2 h-4 w-4" />
                  Upload New Dataset
                </Button>
              </Link>
            )}
            <Link to="/datasets" className="block">
              <Button variant="outline" className="w-full justify-start" data-testid="quick-review-btn">
                <FileSearch className="mr-2 h-4 w-4" />
                Review Datasets
              </Button>
            </Link>
            {hasRole(['admin', 'approver']) && (
              <Link to="/approvals" className="block">
                <Button variant="outline" className="w-full justify-start" data-testid="quick-approvals-btn">
                  <CheckCircle2 className="mr-2 h-4 w-4" />
                  Pending Approvals
                  {stats?.pending_reviews > 0 && (
                    <span className="ml-auto bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400 text-xs px-2 py-0.5 rounded-full">
                      {stats.pending_reviews}
                    </span>
                  )}
                </Button>
              </Link>
            )}
          </CardContent>
        </Card>
      </div>

      {/* No Tenant Warning */}
      {!user?.tenant_id && (
        <Card className="border-amber-200 bg-amber-50 dark:bg-amber-900/10 dark:border-amber-800">
          <CardContent className="p-4">
            <div className="flex items-start gap-3">
              <div className="text-amber-600 mt-0.5">
                <Clock className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-medium text-amber-800 dark:text-amber-400">
                  No Tenant Assigned
                </h3>
                <p className="text-sm text-amber-700 dark:text-amber-500 mt-1">
                  You are not assigned to any tenant yet. Contact an administrator to get assigned to a tenant
                  for full access to data management features.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};
