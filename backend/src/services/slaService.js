const { ROLES, TICKET_STATUS, SOCKET_EVENTS } = require('../config/constants');
const Ticket = require('../models/Ticket');
const Comment = require('../models/Comment');
const logger = require('../config/logger');
const { emitToOrganization } = require('../sockets/socketServer');
const { formatTicket } = require('./ticketService');

const BATCH_SIZE = 50;

/**
 * Scans MongoDB for high/urgent tickets whose SLA deadline has elapsed without
 * a qualifying Admin/Agent comment, marks them overdue atomically (idempotent &
 * multi-instance safe), and emits organization-scoped Socket.IO alerts.
 *
 * Uses a single batched Comment lookup per tick to avoid N+1 queries.
 */
const processOverdueTickets = async (now = new Date()) => {
  const candidates = await Ticket.find({
    slaDeadline: { $ne: null, $lte: now },
    slaMetAt: null,
    isOverdue: false,
    slaAlertSentAt: null,
    status: { $ne: TICKET_STATUS.CLOSED },
  })
    .select('_id organizationId slaDeadline')
    .sort({ slaDeadline: 1 })
    .limit(BATCH_SIZE)
    .lean();

  if (candidates.length === 0) {
    return [];
  }

  // Batch-fetch comments for all candidate tickets in one query (eliminates N+1)
  const candidateIds = candidates.map((c) => c._id);
  const candidateDeadlineMap = new Map(
    candidates.map((c) => [c._id.toString(), c.slaDeadline.getTime()])
  );

  const comments = await Comment.find({ ticketId: { $in: candidateIds } })
    .select('ticketId organizationId authorId createdAt')
    .populate('authorId', 'role')
    .sort({ createdAt: 1 })
    .lean();

  const qualifyingCommentByTicket = new Map();
  for (const comment of comments) {
    const tid = comment.ticketId.toString();
    if (qualifyingCommentByTicket.has(tid)) {
      continue;
    }
    const deadlineMs = candidateDeadlineMap.get(tid);
    const isQualifyingRole =
      comment.authorId &&
      (comment.authorId.role === ROLES.ADMIN || comment.authorId.role === ROLES.AGENT);

    if (isQualifyingRole && comment.createdAt.getTime() <= deadlineMs) {
      qualifyingCommentByTicket.set(tid, comment.createdAt);
    }
  }

  const markedOverdue = [];

  for (const candidate of candidates) {
    const tid = candidate._id.toString();
    try {
      const metAt = qualifyingCommentByTicket.get(tid);
      if (metAt) {
        await Ticket.updateOne(
          {
            _id: candidate._id,
            organizationId: candidate.organizationId,
            slaMetAt: null,
          },
          { $set: { slaMetAt: metAt } }
        );
        continue;
      }

      // Atomic compare-and-swap guarantees idempotency across concurrent worker instances
      const claimed = await Ticket.findOneAndUpdate(
        {
          _id: candidate._id,
          organizationId: candidate.organizationId,
          isOverdue: false,
          slaMetAt: null,
          slaAlertSentAt: null,
          status: { $ne: TICKET_STATUS.CLOSED },
        },
        {
          $set: {
            isOverdue: true,
            slaAlertSentAt: now,
          },
        },
        { new: true }
      )
        .populate('assigneeId', 'name email role')
        .populate('createdBy', 'name email role')
        .lean();

      if (claimed) {
        const formatted = formatTicket(claimed);
        markedOverdue.push(formatted);
        emitToOrganization(claimed.organizationId, SOCKET_EVENTS.TICKET_OVERDUE, {
          ticket: formatted,
          message: `Ticket "${formatted.title}" has breached its SLA deadline`,
          triggeredAt: now.toISOString(),
        });

        logger.info('Ticket marked overdue by SLA worker', {
          ticketId: formatted.id,
          organizationId: formatted.organizationId,
          priority: formatted.priority,
        });
      }
    } catch (err) {
      // Transient failure leaves ticket unclaimed so the next polling tick retries safely
      logger.error('Failed to process SLA candidate ticket', {
        ticketId: tid,
        error: err,
      });
    }
  }

  return markedOverdue;
};

module.exports = {
  processOverdueTickets,
};
