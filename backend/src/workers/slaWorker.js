const env = require('../config/env');
const logger = require('../config/logger');
const { processOverdueTickets } = require('../services/slaService');

let intervalHandle = null;
let isRunning = false;

const runTick = async () => {
  if (isRunning) {
    return;
  }
  isRunning = true;
  try {
    await processOverdueTickets(new Date());
  } catch (err) {
    logger.error('SLA worker tick failed', { error: err });
  } finally {
    isRunning = false;
  }
};

const startSlaWorker = (pollIntervalMs = env.slaPollIntervalMs) => {
  if (intervalHandle) {
    return;
  }

  logger.info('Starting persistent SLA background worker', {
    slaTimeMinutes: env.slaTimeMinutes,
    pollIntervalMs,
  });

  // Immediately process any overdue tickets that elapsed while the API was down
  runTick();

  intervalHandle = setInterval(runTick, pollIntervalMs);
  if (typeof intervalHandle.unref === 'function') {
    intervalHandle.unref();
  }
};

const stopSlaWorker = () => {
  if (intervalHandle) {
    clearInterval(intervalHandle);
    intervalHandle = null;
    logger.info('Stopped SLA background worker');
  }
};

module.exports = {
  startSlaWorker,
  stopSlaWorker,
  runTick,
};
