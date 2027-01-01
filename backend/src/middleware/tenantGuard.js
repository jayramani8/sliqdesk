const AppError = require('../utils/AppError');
const { isValidObjectId } = require('../utils/tenantQuery');


const tenantGuard = (req, _res, next) => {
  if (!req.user || !req.user.organizationId || !isValidObjectId(req.user.organizationId)) {
    return next(new AppError('Valid tenant context is required', 403, 'INVALID_TENANT_CONTEXT'));
  }

  if (req.body && Object.prototype.hasOwnProperty.call(req.body, 'organizationId')) {
    delete req.body.organizationId;
  }
  if (req.query && Object.prototype.hasOwnProperty.call(req.query, 'organizationId')) {
    delete req.query.organizationId;
  }

  req.tenantId = req.user.organizationId;
  return next();
};

module.exports = tenantGuard;
