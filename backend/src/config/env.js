const dotenv = require('dotenv');

dotenv.config();

const parsePositiveNumber = (value, fallback) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  isTest: process.env.NODE_ENV === 'test',
  port: parsePositiveNumber(process.env.PORT, 8000),
  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/sliqdesk',
  jwtSecret:
    process.env.JWT_SECRET ||
    (process.env.NODE_ENV === 'test'
      ? 'sliqdesk-test-secret-key-do-not-use-in-prod'
      : ''),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '24h',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:3000',
  slaTimeMinutes: parsePositiveNumber(process.env.SLA_TIME_MINUTES, 5),
  slaPollIntervalMs: parsePositiveNumber(process.env.SLA_POLL_INTERVAL_MS, 15000),
  bcryptSaltRounds: parsePositiveNumber(process.env.BCRYPT_SALT_ROUNDS, 10),
};

if (!env.jwtSecret && !env.isTest) {
  throw new Error('FATAL: JWT_SECRET environment variable is required.');
}

module.exports = env;
