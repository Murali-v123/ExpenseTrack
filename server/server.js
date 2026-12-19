const dotenv = require('dotenv');

// Explicit environment loading (Phase 2):
// Load dotenv only when ENV_FILE is explicitly provided.
// In Render, Docker, and CI, process.env is injected directly.
if (process.env.ENV_FILE) {
  dotenv.config({ path: process.env.ENV_FILE });
}

const { validateEnv } = require('./config/env');
const connectDB = require('./config/db');
const app = require('./app');

// Validate critical environment configurations at startup
const envConfig = validateEnv();

// Connect to MongoDB
connectDB();

// Automated recurring & reconciliation schedule workers
if (process.env.RECURRING_AUTORUN === 'true') {
  const { startRecurringCron } = require('./services/recurringJob');
  startRecurringCron();
}
if (process.env.RECONCILE_AUTORUN === 'true') {
  const { startReconcileCron } = require('./services/reconcileScheduler');
  startReconcileCron();
}

const PORT = process.env.PORT || 5000;

const server = app.listen(PORT, () => {
  console.log(`[ExpenseTrack] Server running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
});

// Graceful process shutdown
const gracefulShutdown = async (signal) => {
  console.log(`\n[Process] Received ${signal}. Closing HTTP server and database gracefully...`);
  server.close(async () => {
    console.log('[HTTP] Server closed.');
    const mongoose = require('mongoose');
    try {
      await mongoose.connection.close(false);
      console.log('[MongoDB] Connection closed.');
      process.exit(0);
    } catch (err) {
      console.error('[MongoDB] Error closing connection:', err);
      process.exit(1);
    }
  });
};

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));

process.on('unhandledRejection', (err) => {
  console.error(`[Unhandled Rejection] ${err && err.message ? err.message : err}`);
  if (process.env.NODE_ENV === 'production') {
    process.exit(1);
  }
});

module.exports = server;
