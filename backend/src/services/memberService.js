const bcrypt = require('bcryptjs');
const env = require('../config/env');
const { ROLES, TICKET_STATUS } = require('../config/constants');
const User = require('../models/User');
const Ticket = require('../models/Ticket');
const AppError = require('../utils/AppError');
const { withTenant, isValidObjectId } = require('../utils/tenantQuery');
const { formatUser } = require('./authService');

const listMembers = async (organizationId) => {
  const members = await User.find(withTenant(organizationId))
    .select('_id name email role organizationId createdAt')
    .sort({ createdAt: 1 })
    .lean();

  return members.map(formatUser);
};

const addMember = async (organizationId, { name, email, password, role }) => {
  const normalizedEmail = email.toLowerCase().trim();
  const existing = await User.exists({ email: normalizedEmail });
  if (existing) {
    throw new AppError('A user with this email already exists', 409, 'EMAIL_EXISTS');
  }

  const passwordHash = await bcrypt.hash(password, env.bcryptSaltRounds);
  const member = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    passwordHash,
    role,
    organizationId,
  });

  return formatUser(member);
};

const updateMemberRole = async (organizationId, memberId, newRole) => {
  if (!isValidObjectId(memberId)) {
    throw new AppError('Invalid member ID', 400, 'INVALID_ID');
  }

  const member = await User.findOne(withTenant(organizationId, { _id: memberId }));
  if (!member) {
    throw new AppError('Member not found', 404, 'MEMBER_NOT_FOUND');
  }

  if (member.role === ROLES.ADMIN && newRole !== ROLES.ADMIN) {
    const adminCount = await User.countDocuments(
      withTenant(organizationId, { role: ROLES.ADMIN })
    );
    if (adminCount <= 1) {
      throw new AppError(
        'Cannot demote the last admin in the organization',
        400,
        'LAST_ADMIN_REQUIRED'
      );
    }
  }

  member.role = newRole;
  await member.save();

  return formatUser(member);
};

const removeMember = async (organizationId, actorUserId, memberId) => {
  if (!isValidObjectId(memberId)) {
    throw new AppError('Invalid member ID', 400, 'INVALID_ID');
  }

  if (actorUserId === memberId) {
    throw new AppError('You cannot remove your own account', 400, 'CANNOT_REMOVE_SELF');
  }

  const member = await User.findOne(withTenant(organizationId, { _id: memberId }));
  if (!member) {
    throw new AppError('Member not found', 404, 'MEMBER_NOT_FOUND');
  }

  if (member.role === ROLES.ADMIN) {
    const adminCount = await User.countDocuments(
      withTenant(organizationId, { role: ROLES.ADMIN })
    );
    if (adminCount <= 1) {
      throw new AppError(
        'Cannot remove the last admin in the organization',
        400,
        'LAST_ADMIN_REQUIRED'
      );
    }
  }

  await User.deleteOne(withTenant(organizationId, { _id: memberId }));

  // Unassign any non-closed tickets in this org that were assigned to the removed member
  await Ticket.updateMany(
    withTenant(organizationId, {
      assigneeId: member._id,
      status: { $ne: TICKET_STATUS.CLOSED },
    }),
    { $set: { assigneeId: null } }
  );

  return { id: memberId };
};

module.exports = {
  listMembers,
  addMember,
  updateMemberRole,
  removeMember,
};
