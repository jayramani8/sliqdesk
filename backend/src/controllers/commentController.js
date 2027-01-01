const commentService = require('../services/commentService');
const { sendSuccess, sendCreated } = require('../utils/apiResponse');

class CommentController {
  async listComments(req, res, next) {
    try {
      const comments = await commentService.listComments(req.user, req.params.ticketId);
      return sendSuccess(res, comments, 'Comments retrieved');
    } catch (error) {
      return next(error);
    }
  }

  async addComment(req, res, next) {
    try {
      const comment = await commentService.addComment(req.user, req.params.ticketId, req.body);
      return sendCreated(res, comment, 'Comment added successfully');
    } catch (error) {
      return next(error);
    }
  }
}

module.exports = {
  commentController: new CommentController(),
};
