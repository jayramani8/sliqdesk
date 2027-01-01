export const ROLES = {
  ADMIN: 'admin',
  AGENT: 'agent',
  VIEWER: 'viewer',
};

export const TICKET_STATUSES = ['open', 'in_progress', 'resolved', 'closed'];
export const TICKET_PRIORITIES = ['low', 'medium', 'high', 'urgent'];

export const ALLOWED_STATUS_TRANSITIONS = {
  open: ['open', 'in_progress', 'resolved', 'closed'],
  in_progress: ['in_progress', 'open', 'resolved', 'closed'],
  resolved: ['resolved', 'in_progress', 'closed'],
  closed: ['closed'],
};

export const canCreateTicket = (user) =>
  Boolean(user && (user.role === ROLES.ADMIN || user.role === ROLES.AGENT));

export const canManageMembers = (user) => Boolean(user && user.role === ROLES.ADMIN);

export const canAssignTicket = (user) => Boolean(user && user.role === ROLES.ADMIN);

export const canCommentOnTicket = (user, ticket) => {
  if (!user || !ticket) {
    return false;
  }
  if (ticket.status === 'closed') {
    return false;
  }
  return user.role === ROLES.ADMIN || user.role === ROLES.AGENT;
};

export const canEditTicket = (user, ticket) => {
  if (!user || !ticket || ticket.status === 'closed') {
    return false;
  }
  if (user.role === ROLES.ADMIN) {
    return true;
  }
  if (user.role === ROLES.AGENT) {
    return !ticket.assigneeId || ticket.assigneeId === user.id;
  }
  return false;
};

export const formatLabel = (value = '') =>
  value
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');

export const formatDate = (value) => {
  if (!value) {
    return '—';
  }
  return new Date(value).toLocaleString();
};
