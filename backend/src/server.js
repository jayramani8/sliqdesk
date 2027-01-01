const http = require('http');
const env = require('./config/env');
const logger = require('./config/logger');
const { connectDB, disconnectDB } = require('./config/db');
const createApp = require('./app');
const { initSocketServer, closeSocketServer } = require('./sockets/socketServer');
const { startSlaWorker, stopSlaWorker } = require('./workers/slaWorker');

const startServer = async () => {
  try {
    await connectDB(env.mongoUri);

    const app = createApp();
    const httpServer = http.createServer(app);

    initSocketServer(httpServer);
    startSlaWorker(env.slaPollIntervalMs);

    httpServer.listen(env.port, () => {
      logger.info('SliqDesk backend server started', {
        port: env.port,
        env: env.nodeEnv,
        slaTimeMinutes: env.slaTimeMinutes,
      });
    });

    const shutdown = async (signal) => {
      logger.info(`Received ${signal}. Shutting down gracefully...`);
      stopSlaWorker();
      await closeSocketServer();
      await new Promise((resolve) => httpServer.close(resolve));
      await disconnectDB();
      process.exit(0);
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  } catch (err) {
    logger.error('Failed to start server', { error: err });
    process.exit(1);
  }
};

startServer();
