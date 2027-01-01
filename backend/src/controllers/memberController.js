const memberService = require('../services/memberService');
const { sendSuccess, sendCreated } = require('../utils/apiResponse');

class MemberController {
  async listMembers(req, res, next) {
    try {
      const members = await memberService.listMembers(req.user.organizationId);
      return sendSuccess(res, members, 'Members retrieved');
    } catch (error) {
      return next(error);
    }
  }

  async addMember(req, res, next) {
    try {
      const member = await memberService.addMember(req.user.organizationId, req.body);
      return sendCreated(res, member, 'Member added successfully');
    } catch (error) {
      return next(error);
    }
  }

  async updateMemberRole(req, res, next) {
    try {
      const member = await memberService.updateMemberRole(
        req.user.organizationId,
        req.params.memberId,
        req.body.role
      );
      return sendSuccess(res, member, 'Member role updated');
    } catch (error) {
      return next(error);
    }
  }

  async removeMember(req, res, next) {
    try {
      const result = await memberService.removeMember(
        req.user.organizationId,
        req.user.id,
        req.params.memberId
      );
      return sendSuccess(res, result, 'Member removed successfully');
    } catch (error) {
      return next(error);
    }
  }
}

module.exports = {
  memberController: new MemberController(),
};
