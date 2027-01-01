const { ROLES, TICKET_STATUS, SOCKET_EVENTS } = require('../config/constants');
const Comment = require('../models/Comment');
const Ticket = require('../models/Ticket');
const AppError = require('../utils/AppError');
const { withTenant, isValidObjectId } = require('../utils/tenantQuery');
const { emitToOrganization } = require('../sockets/socketServer');

const formatComment = (comment) => ({
  id: comment._id.toString(),
  ticketId: comment.ticketId.toString(),
  organizationId: comment.organizationId.toString(),
  authorId:
    comment.authorId && comment.authorId._id
      ? comment.authorId._id.toString()
      : comment.authorId
        ? comment.authorId.toString()
        : null,
  author:
    comment.authorId && comment.authorId._id
      ? {
          id: comment.authorId._id.toString(),
          name: comment.authorId.name,
          email: comment.authorId.email,
          role: comment.authorId.role,
        }
      : { id: null, name: 'Former Member', email: null, role: null },
  body: comment.body,
  createdAt: comment.createdAt,
  updatedAt: comment.updatedAt,
});

const listComments = async (user, ticketId) => {
  if (!isValidObjectId(ticketId)) {
    throw new AppError('Invalid ticket ID', 400, 'INVALID_ID');
  }

  const ticketExists = await Ticket.exists(withTenant(user.organizationId, { _id: ticketId }));
  if (!ticketExists) {
    throw new AppError('Ticket not found', 404, 'TICKET_NOT_FOUND');
  }

  const comments = await Comment.find(withTenant(user.organizationId, { ticketId }))
    .sort({ createdAt: 1 })
    .populate('authorId', 'name email role')
    .lean();

  return comments.map(formatComment);
};

const addComment = async (user, ticketId, { body }) => {
  if (user.role !== ROLES.ADMIN && user.role !== ROLES.AGENT) {
    throw new AppError('Only admins and agents can add comments', 403, 'FORBIDDEN');
  }

  if (!isValidObjectId(ticketId)) {
    throw new AppError('Invalid ticket ID', 400, 'INVALID_ID');
  }

  const ticket = await Ticket.findOne(withTenant(user.organizationId, { _id: ticketId })).lean();
  if (!ticket) {
    throw new AppError('Ticket not found', 404, 'TICKET_NOT_FOUND');
  }

  if (ticket.status === TICKET_STATUS.CLOSED) {
    throw new AppError('Cannot add comments to a closed ticket', 400, 'TICKET_CLOSED');
  }

  const created = await Comment.create({
    ticketId: ticket._id,
    organizationId: user.organizationId,
    authorId: user.id,
    body: body.trim(),
  });

  // Mark SLA met if an Admin or Agent responded before SLA breach
  if (ticket.slaDeadline && !ticket.slaMetAt && !ticket.isOverdue) {
    await Ticket.updateOne(
      withTenant(user.organizationId, {
        _id: ticket._id,
        slaMetAt: null,
        isOverdue: false,
      }),
      { $set: { slaMetAt: created.createdAt } }
    );
  }

  await created.populate('authorId', 'name email role');

  const formatted = formatComment(created);
  emitToOrganization(user.organizationId, SOCKET_EVENTS.COMMENT_CREATED, formatted);

  return formatted;
};

module.exports = {
  listComments,
  addComment,
};
