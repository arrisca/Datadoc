import React from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Label } from '../components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
import { Separator } from '../components/ui/separator';
import {
  User,
  Palette,
  Shield,
  Building2
} from 'lucide-react';

export const SettingsPage = () => {
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();

  return (
    <div className="max-w-2xl mx-auto space-y-6 animate-fade-in" data-testid="settings-page">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-heading font-bold tracking-tight">Settings</h1>
        <p className="text-muted-foreground">
          Manage your account and preferences
        </p>
      </div>

      {/* Profile Section */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg font-heading flex items-center gap-2">
            <User className="h-5 w-5" />
            Profile
          </CardTitle>
          <CardDescription>Your account information</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label className="text-muted-foreground text-sm">Name</Label>
              <p className="font-medium">{user?.name}</p>
            </div>
            <div>
              <Label className="text-muted-foreground text-sm">Email</Label>
              <p className="font-medium">{user?.email}</p>
            </div>
          </div>
          <Separator />
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label className="text-muted-foreground text-sm">Role</Label>
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-primary" />
                <p className="font-medium capitalize">{user?.role?.replace('_', ' ')}</p>
              </div>
            </div>
            <div>
              <Label className="text-muted-foreground text-sm">Tenant</Label>
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-primary" />
                <p className="font-medium">
                  {user?.tenant_id ? user.tenant_id.slice(0, 8) + '...' : 'Unassigned'}
                </p>
              </div>
            </div>
          </div>
          <Separator />
          <div>
            <Label className="text-muted-foreground text-sm">Account Created</Label>
            <p className="font-medium">
              {user?.created_at ? new Date(user.created_at).toLocaleDateString('en-US', {
                month: 'long',
                day: 'numeric',
                year: 'numeric'
              }) : '-'}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Appearance Section */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg font-heading flex items-center gap-2">
            <Palette className="h-5 w-5" />
            Appearance
          </CardTitle>
          <CardDescription>Customize how the application looks</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <Label>Theme</Label>
              <p className="text-sm text-muted-foreground">
                Choose between light and dark mode
              </p>
            </div>
            <Select value={theme} onValueChange={setTheme}>
              <SelectTrigger className="w-32" data-testid="theme-select">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="light">Light</SelectItem>
                <SelectItem value="dark">Dark</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Role Permissions Info */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg font-heading flex items-center gap-2">
            <Shield className="h-5 w-5" />
            Role Permissions
          </CardTitle>
          <CardDescription>What you can do based on your role</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {user?.role === 'admin' && (
              <div className="p-3 bg-primary/5 rounded-md">
                <p className="font-medium text-sm">Admin</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Full access: Create tenants, manage users, upload/review/approve data, publish to data lake
                </p>
              </div>
            )}
            {user?.role === 'data_steward' && (
              <div className="p-3 bg-primary/5 rounded-md">
                <p className="font-medium text-sm">Data Steward</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Upload datasets, review and edit data records, submit for approval, view audit logs
                </p>
              </div>
            )}
            {user?.role === 'approver' && (
              <div className="p-3 bg-primary/5 rounded-md">
                <p className="font-medium text-sm">Approver</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Review datasets, approve or reject submissions, publish approved data to data lake
                </p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
