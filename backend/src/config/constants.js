const ROLES = Object.freeze({
  ADMIN: 'admin',
  AGENT: 'agent',
  VIEWER: 'viewer',
});

const ROLE_VALUES = Object.freeze(Object.values(ROLES));

const TICKET_STATUS = Object.freeze({
  OPEN: 'open',
  IN_PROGRESS: 'in_progress',
  RESOLVED: 'resolved',
  CLOSED: 'closed',
});

const TICKET_STATUS_VALUES = Object.freeze(Object.values(TICKET_STATUS));

const TICKET_PRIORITY = Object.freeze({
  LOW: 'low',
  MEDIUM: 'medium',
  HIGH: 'high',
  URGENT: 'urgent',
});

const TICKET_PRIORITY_VALUES = Object.freeze(Object.values(TICKET_PRIORITY));

const SLA_PRIORITIES = Object.freeze([TICKET_PRIORITY.HIGH, TICKET_PRIORITY.URGENT]);

const ALLOWED_STATUS_TRANSITIONS = Object.freeze({
  [TICKET_STATUS.OPEN]: [
    TICKET_STATUS.IN_PROGRESS,
    TICKET_STATUS.RESOLVED,
    TICKET_STATUS.CLOSED,
  ],
  [TICKET_STATUS.IN_PROGRESS]: [
    TICKET_STATUS.OPEN,
    TICKET_STATUS.RESOLVED,
    TICKET_STATUS.CLOSED,
  ],
  [TICKET_STATUS.RESOLVED]: [TICKET_STATUS.IN_PROGRESS, TICKET_STATUS.CLOSED],
  [TICKET_STATUS.CLOSED]: [],
});

const SOCKET_EVENTS = Object.freeze({
  TICKET_CREATED: 'ticket:created',
  TICKET_UPDATED: 'ticket:updated',
  COMMENT_CREATED: 'comment:created',
  TICKET_OVERDUE: 'ticket:overdue',
});

module.exports = {
  ROLES,
  ROLE_VALUES,
  TICKET_STATUS,
  TICKET_STATUS_VALUES,
  TICKET_PRIORITY,
  TICKET_PRIORITY_VALUES,
  SLA_PRIORITIES,
  ALLOWED_STATUS_TRANSITIONS,
  SOCKET_EVENTS,
};
