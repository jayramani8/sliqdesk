const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const { isValidObjectId } = require('../utils/tenantQuery');

const authenticate = async (req, _res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next(new AppError('Authentication token is required', 401, 'UNAUTHORIZED'));
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return next(new AppError('Authentication token is required', 401, 'UNAUTHORIZED'));
    }

    const payload = jwt.verify(token, env.jwtSecret);
    if (!payload.sub || !payload.orgId || !isValidObjectId(payload.sub) || !isValidObjectId(payload.orgId)) {
      return next(new AppError('Invalid token payload', 401, 'UNAUTHORIZED'));
    }

    const user = await User.findOne({
      _id: payload.sub,
      organizationId: payload.orgId,
    })
      .select('_id name email role organizationId')
      .lean();

    if (!user) {
      return next(new AppError('User account no longer exists', 401, 'UNAUTHORIZED'));
    }

    req.user = {
      id: user._id.toString(),
      organizationId: user.organizationId.toString(),
      role: user.role,
      name: user.name,
      email: user.email,
    };

    return next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return next(new AppError('Token has expired', 401, 'TOKEN_EXPIRED'));
    }
    if (err.name === 'JsonWebTokenError') {
      return next(new AppError('Invalid authentication token', 401, 'INVALID_TOKEN'));
    }
    return next(err);
  }
};

module.exports = authenticate;
