const express = require('express');
const Joi = require('joi');
const { ticketController } = require('../controllers/ticketController');
const { commentController } = require('../controllers/commentController');
const authenticate = require('../middleware/authenticate');
const tenantGuard = require('../middleware/tenantGuard');
const authorizeRoles = require('../middleware/authorizeRoles');
const validate = require('../middleware/validate');
const { ROLES, TICKET_STATUS_VALUES, TICKET_PRIORITY_VALUES } = require('../config/constants');

const router = express.Router();

const objectIdPattern = /^[0-9a-fA-F]{24}$/;

const createTicketSchema = {
  body: Joi.object({
    title: Joi.string().trim().min(3).max(200).required(),
    description: Joi.string().trim().min(1).max(5000).required(),
    priority: Joi.string()
      .valid(...TICKET_PRIORITY_VALUES)
      .default('medium'),
    assigneeId: Joi.string().pattern(objectIdPattern).allow(null, '').optional(),
  }),
};

const listTicketsSchema = {
  query: Joi.object({
    status: Joi.string()
      .valid(...TICKET_STATUS_VALUES)
      .optional(),
    priority: Joi.string()
      .valid(...TICKET_PRIORITY_VALUES)
      .optional(),
    assigneeId: Joi.alternatives()
      .try(Joi.string().valid('unassigned'), Joi.string().pattern(objectIdPattern))
      .optional(),
    isOverdue: Joi.boolean().optional(),
    search: Joi.string().trim().max(100).optional(),
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(10),
  }),
};

const updateTicketSchema = {
  body: Joi.object({
    title: Joi.string().trim().min(3).max(200).optional(),
    description: Joi.string().trim().min(1).max(5000).optional(),
    status: Joi.string()
      .valid(...TICKET_STATUS_VALUES)
      .optional(),
    priority: Joi.string()
      .valid(...TICKET_PRIORITY_VALUES)
      .optional(),
    assigneeId: Joi.string().pattern(objectIdPattern).allow(null, '').optional(),
  }).min(1),
};

const assignTicketSchema = {
  body: Joi.object({
    assigneeId: Joi.string().pattern(objectIdPattern).allow(null, '').required(),
  }),
};

const addCommentSchema = {
  body: Joi.object({
    body: Joi.string().trim().min(1).max(3000).required(),
  }),
};

router.use(authenticate, tenantGuard);

// Ticket stats & list
router.get('/stats', ticketController.getDashboardStats);
router.get('/', validate(listTicketsSchema), ticketController.listTickets);

// Create ticket (Admin & Agent)
router.post(
  '/',
  authorizeRoles(ROLES.ADMIN, ROLES.AGENT),
  validate(createTicketSchema),
  ticketController.createTicket
);

// Single ticket operations
router.get('/:ticketId', ticketController.getTicketById);
router.patch(
  '/:ticketId',
  authorizeRoles(ROLES.ADMIN, ROLES.AGENT),
  validate(updateTicketSchema),
  ticketController.updateTicket
);
router.patch(
  '/:ticketId/assign',
  authorizeRoles(ROLES.ADMIN),
  validate(assignTicketSchema),
  ticketController.assignTicket
);

// Ticket comments
router.get('/:ticketId/comments', commentController.listComments);
router.post(
  '/:ticketId/comments',
  authorizeRoles(ROLES.ADMIN, ROLES.AGENT),
  validate(addCommentSchema),
  commentController.addComment
);

module.exports = router;
