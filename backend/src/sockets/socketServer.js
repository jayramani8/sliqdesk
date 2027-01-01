const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const logger = require('../config/logger');
const User = require('../models/User');
const { isValidObjectId } = require('../utils/tenantQuery');

let ioInstance = null;

const getOrgRoom = (organizationId) => `org:${organizationId.toString()}`;

const initSocketServer = (httpServer) => {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: env.corsOrigin,
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  ioInstance.use(async (socket, next) => {
    try {
      const authToken = socket.handshake.auth && socket.handshake.auth.token;
      const headerToken = socket.handshake.headers && socket.handshake.headers.authorization;
      let token = authToken;

      if (!token && headerToken && headerToken.startsWith('Bearer ')) {
        token = headerToken.slice(7).trim();
      }

      if (!token) {
        return next(new Error('Authentication token is required'));
      }

      const payload = jwt.verify(token, env.jwtSecret);
      if (
        !payload.sub ||
        !payload.orgId ||
        !isValidObjectId(payload.sub) ||
        !isValidObjectId(payload.orgId)
      ) {
        return next(new Error('Invalid authentication token'));
      }

      const user = await User.findOne({
        _id: payload.sub,
        organizationId: payload.orgId,
      })
        .select('_id name email role organizationId')
        .lean();

      if (!user) {
        return next(new Error('User not found'));
      }

      socket.user = {
        id: user._id.toString(),
        organizationId: user.organizationId.toString(),
        role: user.role,
        name: user.name,
        email: user.email,
      };

      return next();
    } catch (_err) {
      return next(new Error('Authentication failed'));
    }
  });

  ioInstance.on('connection', (socket) => {
    const orgRoom = getOrgRoom(socket.user.organizationId);
    socket.join(orgRoom);

    logger.info('Socket connected', {
      socketId: socket.id,
      userId: socket.user.id,
      organizationId: socket.user.organizationId,
    });

    socket.on('disconnect', (reason) => {
      logger.info('Socket disconnected', {
        socketId: socket.id,
        userId: socket.user.id,
        reason,
      });
    });
  });

  return ioInstance;
};

const emitToOrganization = (organizationId, eventName, payload) => {
  if (!ioInstance || !organizationId) {
    return;
  }
  ioInstance.to(getOrgRoom(organizationId)).emit(eventName, payload);
};

const getIO = () => ioInstance;

const closeSocketServer = async () => {
  if (ioInstance) {
    await new Promise((resolve) => ioInstance.close(resolve));
    ioInstance = null;
  }
};

module.exports = {
  initSocketServer,
  emitToOrganization,
  getOrgRoom,
  getIO,
  closeSocketServer,
};
