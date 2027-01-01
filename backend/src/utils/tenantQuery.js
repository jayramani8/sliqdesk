const mongoose = require('mongoose');
const AppError = require('./AppError');

/**
 * Ensures every tenant-scoped database filter includes the authenticated organizationId
 * and prevents callers from overriding organizationId via filter properties.
 */
const withTenant = (organizationId, filter = {}) => {
  if (!organizationId || !mongoose.Types.ObjectId.isValid(organizationId)) {
    throw new AppError('Invalid tenant context', 403, 'INVALID_TENANT_CONTEXT');
  }
  const { organizationId: _ignored, ...safeFilter } = filter;
  return {
    ...safeFilter,
    organizationId: new mongoose.Types.ObjectId(organizationId),
  };
};

const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

module.exports = {
  withTenant,
  isValidObjectId,
};
