import { formatLabel } from '../utils/constants';

export const StatusBadge = ({ status }) => (
  <span className={`badge badge-${status}`}>{formatLabel(status)}</span>
);

export const PriorityBadge = ({ priority }) => (
  <span className={`badge badge-${priority}`}>{formatLabel(priority)}</span>
);

export const RoleBadge = ({ role }) => (
  <span className={`badge badge-${role}`}>{formatLabel(role)}</span>
);

export const OverdueBadge = () => <span className="badge badge-overdue">SLA Overdue</span>;
