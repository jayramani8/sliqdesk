const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const env = require('./config/env');
const sanitizeRequest = require('./middleware/sanitizeRequest');
const { apiRateLimiter } = require('./middleware/rateLimiter');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
const authRoutes = require('./routes/authRoutes');
const memberRoutes = require('./routes/memberRoutes');
const ticketRoutes = require('./routes/ticketRoutes');

const createApp = () => {
  const app = express();

  app.set('trust proxy', 1);

  // Security headers
  app.use(helmet());

  // Strict CORS
  const allowedOrigins = env.corsOrigin.split(',').map((o) => o.trim());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error('Not allowed by CORS'));
      },
      credentials: true,
    })
  );

  // Body parsing with size cap
  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: true, limit: '100kb' }));

  // NoSQL injection protection
  app.use(sanitizeRequest);

  // General API rate limiter
  app.use('/api', apiRateLimiter);

  // Health check endpoint
  app.get('/api/health', (_req, res) => {
    res.status(200).json({
      success: true,
      message: 'SliqDesk API is healthy',
      data: {
        status: 'ok',
        timestamp: new Date().toISOString(),
      },
    });
  });

  // Feature routes
  app.use('/api/auth', authRoutes);
  app.use('/api/members', memberRoutes);
  app.use('/api/tickets', ticketRoutes);

  // Centralized 404 & error handlers
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
};

module.exports = createApp;
