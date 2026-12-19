const mongoose = require('mongoose');
const logger = require('../utils/logger');

const indexDiagnostics = {
  checked: false,
  healthy: true,
  degradedFeatures: [],
  details: {},
  lastCheckedAt: null,
};

/**
 * Non-destructive verification of critical production indexes.
 * Respects autoIndex: false in production (never runs syncIndexes() blindly in prod).
 */
async function verifyCriticalIndexes() {
  try {
    if (mongoose.connection.readyState !== 1) {
      indexDiagnostics.checked = false;
      indexDiagnostics.healthy = false;
      indexDiagnostics.degradedFeatures = ['database'];
      return indexDiagnostics;
    }

    const { Expense } = require('../models/Expense');
    const { SavingsControl } = require('../models/SavingsControl');
    const { Category } = require('../models/Category');
    const Session = require('../models/Session');

    const [expenseIdx, controlIdx, categoryIdx, sessionIdx] = await Promise.all([
      Expense.collection.indexes().catch(() => []),
      SavingsControl.collection.indexes().catch(() => []),
      Category.collection.indexes().catch(() => []),
      Session.collection.indexes().catch(() => []),
    ]);

    const hasRecurringPartialIdx = expenseIdx.some(
      (idx) =>
        idx.unique === true &&
        idx.partialFilterExpression &&
        idx.partialFilterExpression.recurringId
    );
    const hasControlUniqueIdx = controlIdx.some(
      (idx) => idx.unique === true && idx.key && idx.key.userId === 1
    );
    const hasCategoryUniqueIdx = categoryIdx.some(
      (idx) => idx.unique === true && idx.key && idx.key.nameLower === 1
    );
    const hasSessionUniqueIdx = sessionIdx.some(
      (idx) => idx.unique === true && idx.key && idx.key.jti === 1
    );

    const degraded = [];
    if (!hasRecurringPartialIdx) degraded.push('recurring_idempotency_index');
    if (!hasControlUniqueIdx) degraded.push('savings_control_unique_index');
    if (!hasCategoryUniqueIdx) degraded.push('category_unique_index');
    if (!hasSessionUniqueIdx) degraded.push('session_jti_unique_index');

    indexDiagnostics.checked = true;
    indexDiagnostics.healthy = degraded.length === 0;
    indexDiagnostics.degradedFeatures = degraded;
    indexDiagnostics.details = {
      recurringPartialUniqueIndex: hasRecurringPartialIdx,
      savingsControlUniqueIndex: hasControlUniqueIdx,
      categoryUniqueIndex: hasCategoryUniqueIdx,
      sessionJtiUniqueIndex: hasSessionUniqueIdx,
    };
    indexDiagnostics.lastCheckedAt = new Date().toISOString();

    if (degraded.length > 0) {
      logger.warn({ degraded }, 'Critical database indexes missing — run migrate-v2.js --apply');
    } else {
      logger.info('Critical database indexes verified.');
    }
  } catch (err) {
    indexDiagnostics.checked = true;
    indexDiagnostics.healthy = false;
    indexDiagnostics.degradedFeatures = ['index_verification_failed'];
    logger.warn({ err: err.message }, 'Warning verifying database indexes');
  }

  return indexDiagnostics;
}

function getIndexDiagnostics() {
  return { ...indexDiagnostics };
}

const connectDB = async () => {
  try {
    const mongoURI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/expensetrack';

    const conn = await mongoose.connect(mongoURI, {
      autoIndex: process.env.NODE_ENV !== 'production',
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
    });

    logger.info({ host: conn.connection.host }, 'MongoDB connected');
    await verifyCriticalIndexes();
  } catch (error) {
    logger.error({ err: error.message }, 'MongoDB connection error');
    if (process.env.NODE_ENV === 'production') {
      process.exit(1);
    }
  }
};

mongoose.connection.on('disconnected', () => {
  logger.warn('MongoDB connection lost. Attempting reconnect...');
});

mongoose.connection.on('reconnected', () => {
  logger.info('MongoDB connection restored.');
  verifyCriticalIndexes().catch(() => {});
});

module.exports = connectDB;
module.exports.verifyCriticalIndexes = verifyCriticalIndexes;
module.exports.getIndexDiagnostics = getIndexDiagnostics;
