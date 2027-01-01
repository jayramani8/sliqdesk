const mongoose = require('mongoose');
const {
  TICKET_STATUS,
  TICKET_STATUS_VALUES,
  TICKET_PRIORITY,
  TICKET_PRIORITY_VALUES,
} = require('../config/constants');

const ticketSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Ticket title is required'],
      trim: true,
      minlength: [3, 'Title must be at least 3 characters'],
      maxlength: [200, 'Title cannot exceed 200 characters'],
    },
    description: {
      type: String,
      required: [true, 'Ticket description is required'],
      trim: true,
      minlength: [1, 'Description is required'],
      maxlength: [5000, 'Description cannot exceed 5000 characters'],
    },
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      immutable: true,
    },
    status: {
      type: String,
      enum: TICKET_STATUS_VALUES,
      default: TICKET_STATUS.OPEN,
    },
    priority: {
      type: String,
      enum: TICKET_PRIORITY_VALUES,
      default: TICKET_PRIORITY.MEDIUM,
    },
    assigneeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },
    isOverdue: {
      type: Boolean,
      default: false,
    },
    slaDeadline: {
      type: Date,
      default: null,
    },
    slaMetAt: {
      type: Date,
      default: null,
    },
    slaAlertSentAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Primary tenant listing & sorting
ticketSchema.index({ organizationId: 1, createdAt: -1 });
// Filtered ticket queries scoped to tenant
ticketSchema.index({ organizationId: 1, status: 1, priority: 1, assigneeId: 1 });
// Fast tenant-scoped lookup by ticket ID
ticketSchema.index({ organizationId: 1, _id: 1 });
// Persistent SLA background worker polling index
ticketSchema.index({ isOverdue: 1, slaMetAt: 1, slaDeadline: 1 });

module.exports = mongoose.model('Ticket', ticketSchema);
