const mongoose = require('mongoose');
const env = require('../config/env');
const {
  ROLES,
  TICKET_STATUS,
  SLA_PRIORITIES,
  ALLOWED_STATUS_TRANSITIONS,
  SOCKET_EVENTS,
} = require('../config/constants');
const Ticket = require('../models/Ticket');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const { withTenant, isValidObjectId } = require('../utils/tenantQuery');
const { parsePagination, buildPaginationMeta } = require('../utils/pagination');
const { emitToOrganization } = require('../sockets/socketServer');

const USER_POPULATE_FIELDS = 'name email role';

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const formatUserRef = (ref) => {
  if (!ref) {
    return null;
  }
  if (typeof ref === 'object' && ref._id) {
    return {
      id: ref._id.toString(),
      name: ref.name,
      email: ref.email,
      role: ref.role,
    };
  }
  return { id: ref.toString(), name: 'Former Member', email: null, role: null };
};

const formatTicket = (ticket) => ({
  id: ticket._id.toString(),
  title: ticket.title,
  description: ticket.description,
  organizationId: ticket.organizationId.toString(),
  status: ticket.status,
  priority: ticket.priority,
  assigneeId: ticket.assigneeId && ticket.assigneeId._id
    ? ticket.assigneeId._id.toString()
    : ticket.assigneeId
      ? ticket.assigneeId.toString()
      : null,
  assignee: ticket.assigneeId ? formatUserRef(ticket.assigneeId) : null,
  createdBy: ticket.createdBy && ticket.createdBy._id
    ? ticket.createdBy._id.toString()
    : ticket.createdBy
      ? ticket.createdBy.toString()
      : null,
  creator: ticket.createdBy ? formatUserRef(ticket.createdBy) : null,
  isOverdue: Boolean(ticket.isOverdue),
  slaDeadline: ticket.slaDeadline || null,
  slaMetAt: ticket.slaMetAt || null,
  createdAt: ticket.createdAt,
  updatedAt: ticket.updatedAt,
});

const validateAssigneeInOrg = async (organizationId, assigneeId) => {
  if (!isValidObjectId(assigneeId)) {
    throw new AppError('Invalid assignee ID', 400, 'INVALID_ASSIGNEE');
  }
  const assignee = await User.exists(withTenant(organizationId, { _id: assigneeId }));
  if (!assignee) {
    throw new AppError('Assignee does not belong to this organization', 400, 'INVALID_ASSIGNEE');
  }
};

const computeSlaDeadline = (priority) => {
  if (!SLA_PRIORITIES.includes(priority)) {
    return null;
  }
  return new Date(Date.now() + env.slaTimeMinutes * 60 * 1000);
};

const createTicket = async (user, { title, description, priority, assigneeId }) => {
  if (user.role === ROLES.VIEWER) {
    throw new AppError('Viewers cannot create tickets', 403, 'FORBIDDEN');
  }

  let resolvedAssigneeId = null;
  if (assigneeId !== undefined && assigneeId !== null && assigneeId !== '') {
    if (user.role !== ROLES.ADMIN) {
      throw new AppError('Only admins can assign tickets', 403, 'FORBIDDEN');
    }
    await validateAssigneeInOrg(user.organizationId, assigneeId);
    resolvedAssigneeId = assigneeId;
  }

  const slaDeadline = computeSlaDeadline(priority);

  const created = await Ticket.create({
    title: title.trim(),
    description: description.trim(),
    organizationId: user.organizationId,
    status: TICKET_STATUS.OPEN,
    priority,
    assigneeId: resolvedAssigneeId,
    createdBy: user.id,
    isOverdue: false,
    slaDeadline,
  });

  await created.populate([
    { path: 'assigneeId', select: USER_POPULATE_FIELDS },
    { path: 'createdBy', select: USER_POPULATE_FIELDS },
  ]);

  const formatted = formatTicket(created);
  emitToOrganization(user.organizationId, SOCKET_EVENTS.TICKET_CREATED, formatted);

  return formatted;
};

const listTickets = async (user, query = {}) => {
  const { page, limit, skip } = parsePagination(query);
  const filter = {};

  if (query.status) {
    filter.status = query.status;
  }
  if (query.priority) {
    filter.priority = query.priority;
  }
  if (query.assigneeId) {
    if (query.assigneeId === 'unassigned') {
      filter.assigneeId = null;
    } else if (isValidObjectId(query.assigneeId)) {
      filter.assigneeId = new mongoose.Types.ObjectId(query.assigneeId);
    } else {
      throw new AppError('Invalid assigneeId filter', 400, 'INVALID_ID');
    }
  }
  if (query.isOverdue === 'true' || query.isOverdue === true) {
    filter.isOverdue = true;
  } else if (query.isOverdue === 'false' || query.isOverdue === false) {
    filter.isOverdue = false;
  }
  if (query.search && typeof query.search === 'string' && query.search.trim()) {
    filter.title = { $regex: escapeRegex(query.search.trim()), $options: 'i' };
  }

  const tenantFilter = withTenant(user.organizationId, filter);

  const [tickets, total] = await Promise.all([
    Ticket.find(tenantFilter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('assigneeId', USER_POPULATE_FIELDS)
      .populate('createdBy', USER_POPULATE_FIELDS)
      .lean(),
    Ticket.countDocuments(tenantFilter),
  ]);

  return {
    tickets: tickets.map(formatTicket),
    meta: buildPaginationMeta({ page, limit, total }),
  };
};

const getDashboardStats = async (user) => {
  const orgObjectId = new mongoose.Types.ObjectId(user.organizationId);

  const [result] = await Ticket.aggregate([
    { $match: { organizationId: orgObjectId } },
    {
      $facet: {
        totals: [
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              overdue: { $sum: { $cond: ['$isOverdue', 1, 0] } },
              unassigned: {
                $sum: { $cond: [{ $eq: ['$assigneeId', null] }, 1, 0] },
              },
            },
          },
        ],
        byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
        byPriority: [{ $group: { _id: '$priority', count: { $sum: 1 } } }],
      },
    },
  ]);

  const totals = (result && result.totals[0]) || { total: 0, overdue: 0, unassigned: 0 };
  const byStatus = { open: 0, in_progress: 0, resolved: 0, closed: 0 };
  const byPriority = { low: 0, medium: 0, high: 0, urgent: 0 };

  if (result) {
    for (const item of result.byStatus) {
      if (item._id in byStatus) {
        byStatus[item._id] = item.count;
      }
    }
    for (const item of result.byPriority) {
      if (item._id in byPriority) {
        byPriority[item._id] = item.count;
      }
    }
  }

  return {
    total: totals.total,
    overdue: totals.overdue,
    unassigned: totals.unassigned,
    byStatus,
    byPriority,
  };
};

const getTicketById = async (user, ticketId) => {
  if (!isValidObjectId(ticketId)) {
    throw new AppError('Invalid ticket ID', 400, 'INVALID_ID');
  }

  const ticket = await Ticket.findOne(withTenant(user.organizationId, { _id: ticketId }))
    .populate('assigneeId', USER_POPULATE_FIELDS)
    .populate('createdBy', USER_POPULATE_FIELDS)
    .lean();

  if (!ticket) {
    throw new AppError('Ticket not found', 404, 'TICKET_NOT_FOUND');
  }

  return formatTicket(ticket);
};

const updateTicket = async (user, ticketId, updates) => {
  if (user.role === ROLES.VIEWER) {
    throw new AppError('Viewers cannot update tickets', 403, 'FORBIDDEN');
  }
  if (!isValidObjectId(ticketId)) {
    throw new AppError('Invalid ticket ID', 400, 'INVALID_ID');
  }

  const ticket = await Ticket.findOne(withTenant(user.organizationId, { _id: ticketId })).lean();
  if (!ticket) {
    throw new AppError('Ticket not found', 404, 'TICKET_NOT_FOUND');
  }

  if (ticket.status === TICKET_STATUS.CLOSED) {
    throw new AppError('Closed tickets cannot be modified', 400, 'TICKET_CLOSED');
  }

  if (user.role === ROLES.AGENT) {
    if (updates.assigneeId !== undefined) {
      throw new AppError('Only admins can assign or reassign tickets', 403, 'FORBIDDEN');
    }
    const isAssignedToAnother =
      ticket.assigneeId !== null && ticket.assigneeId.toString() !== user.id;
    if (isAssignedToAnother) {
      throw new AppError(
        'Agents can only update unassigned tickets or tickets assigned to themselves',
        403,
        'FORBIDDEN'
      );
    }
  }

  const setFields = {};

  if (updates.status !== undefined && updates.status !== ticket.status) {
    const allowedNext = ALLOWED_STATUS_TRANSITIONS[ticket.status] || [];
    if (!allowedNext.includes(updates.status)) {
      throw new AppError(
        `Invalid status transition from '${ticket.status}' to '${updates.status}'`,
        400,
        'INVALID_STATUS_TRANSITION'
      );
    }
    setFields.status = updates.status;
  }

  if (updates.title !== undefined) {
    setFields.title = updates.title.trim();
  }
  if (updates.description !== undefined) {
    setFields.description = updates.description.trim();
  }
  if (updates.priority !== undefined && updates.priority !== ticket.priority) {
    setFields.priority = updates.priority;
    const targetStatus = setFields.status || ticket.status;
    if (
      SLA_PRIORITIES.includes(updates.priority) &&
      !ticket.slaDeadline &&
      !ticket.slaMetAt &&
      targetStatus !== TICKET_STATUS.CLOSED
    ) {
      setFields.slaDeadline = computeSlaDeadline(updates.priority);
    }
  }

  if (updates.assigneeId !== undefined) {
    if (updates.assigneeId === null || updates.assigneeId === '') {
      setFields.assigneeId = null;
    } else {
      await validateAssigneeInOrg(user.organizationId, updates.assigneeId);
      setFields.assigneeId = updates.assigneeId;
    }
  }

  // Atomic update guarded by expected current status & non-closed state to prevent concurrent races
  const updated = await Ticket.findOneAndUpdate(
    withTenant(user.organizationId, {
      _id: ticket._id,
      status: ticket.status,
    }),
    { $set: setFields },
    { new: true, runValidators: true }
  )
    .populate('assigneeId', USER_POPULATE_FIELDS)
    .populate('createdBy', USER_POPULATE_FIELDS)
    .lean();

  if (!updated) {
    throw new AppError(
      'Ticket was modified concurrently; please refresh and try again',
      409,
      'CONCURRENT_MODIFICATION'
    );
  }

  const formatted = formatTicket(updated);
  emitToOrganization(user.organizationId, SOCKET_EVENTS.TICKET_UPDATED, formatted);

  return formatted;
};

const assignTicket = async (user, ticketId, assigneeId) => {
  if (user.role !== ROLES.ADMIN) {
    throw new AppError('Only admins can assign tickets', 403, 'FORBIDDEN');
  }
  return updateTicket(user, ticketId, { assigneeId: assigneeId || null });
};

module.exports = {
  createTicket,
  listTickets,
  getDashboardStats,
  getTicketById,
  updateTicket,
  assignTicket,
  formatTicket,
};
