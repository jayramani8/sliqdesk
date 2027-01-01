const ticketService = require('../services/ticketService');
const { sendSuccess, sendCreated } = require('../utils/apiResponse');

class TicketController {
  async createTicket(req, res, next) {
    try {
      const ticket = await ticketService.createTicket(req.user, req.body);
      return sendCreated(res, ticket, 'Ticket created successfully');
    } catch (error) {
      return next(error);
    }
  }

  async listTickets(req, res, next) {
    try {
      const { tickets, meta } = await ticketService.listTickets(req.user, req.query);
      return sendSuccess(res, tickets, 'Tickets retrieved', 200, meta);
    } catch (error) {
      return next(error);
    }
  }

  async getDashboardStats(req, res, next) {
    try {
      const stats = await ticketService.getDashboardStats(req.user);
      return sendSuccess(res, stats, 'Dashboard statistics retrieved');
    } catch (error) {
      return next(error);
    }
  }

  async getTicketById(req, res, next) {
    try {
      const ticket = await ticketService.getTicketById(req.user, req.params.ticketId);
      return sendSuccess(res, ticket, 'Ticket retrieved');
    } catch (error) {
      return next(error);
    }
  }

  async updateTicket(req, res, next) {
    try {
      const ticket = await ticketService.updateTicket(req.user, req.params.ticketId, req.body);
      return sendSuccess(res, ticket, 'Ticket updated successfully');
    } catch (error) {
      return next(error);
    }
  }

  async assignTicket(req, res, next) {
    try {
      const ticket = await ticketService.assignTicket(
        req.user,
        req.params.ticketId,
        req.body.assigneeId
      );
      return sendSuccess(res, ticket, 'Ticket assignment updated');
    } catch (error) {
      return next(error);
    }
  }
}

module.exports = {
  ticketController: new TicketController(),
};
