import React from 'react';
import { cn } from '../lib/utils';

const statusConfig = {
  draft: { label: 'Draft', className: 'status-neutral' },
  pending_review: { label: 'Pending Review', className: 'status-warning' },
  pending: { label: 'Pending', className: 'status-warning' },
  approved: { label: 'Approved', className: 'status-success' },
  rejected: { label: 'Rejected', className: 'status-error' },
  published: { label: 'Published', className: 'status-success' },
};

export const StatusBadge = ({ status, className }) => {
  const config = statusConfig[status] || { label: status, className: 'status-neutral' };

  return (
    <span
      className={cn('status-badge', config.className, className)}
      data-testid={`status-badge-${status}`}
    >
      {config.label}
    </span>
  );
};
