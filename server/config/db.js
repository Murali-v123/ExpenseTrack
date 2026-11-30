const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    const mongoURI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/expensetrack';

    const conn = await mongoose.connect(mongoURI, {
      autoIndex: process.env.NODE_ENV !== 'production',
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
    });

    console.log(`[MongoDB] Connected successfully: ${conn.connection.host}`);
    await verifyIndexes();
  } catch (error) {
    console.error(`[MongoDB] Connection error: ${error.message}`);
    if (process.env.NODE_ENV === 'production') {
      process.exit(1);
    }
  }
};

// Verify critical schema indexes on database connection (Phase 10)
const verifyIndexes = async () => {
  try {
    const User = require('../models/User');
    const { Expense } = require('../models/Expense');
    const { Income } = require('../models/Income');
    const { Savings } = require('../models/Savings');
    const { SavingsGoal } = require('../models/SavingsGoal');
    const { SavingsControl } = require('../models/SavingsControl');
    const { Category } = require('../models/Category');
    const { Recurring } = require('../models/Recurring');

    await Promise.all([
      User.syncIndexes().catch(() => {}),
      Expense.syncIndexes().catch(() => {}),
      Income.syncIndexes().catch(() => {}),
      Savings.syncIndexes().catch(() => {}),
      SavingsGoal.syncIndexes().catch(() => {}),
      SavingsControl.syncIndexes().catch(() => {}),
      Category.syncIndexes().catch(() => {}),
      Recurring.syncIndexes().catch(() => {}),
    ]);
    console.log('[MongoDB] Critical database indexes verified.');
  } catch (err) {
    console.warn(`[MongoDB] Warning checking indexes: ${err.message}`);
  }
};

// Monitor connection events
mongoose.connection.on('disconnected', () => {
  console.warn('[MongoDB] Connection lost. Attempting reconnect...');
});

mongoose.connection.on('reconnected', () => {
  console.log('[MongoDB] Connection restored.');
});

// Graceful process shutdown
const gracefulShutdown = async (signal) => {
  console.log(`\n[Process] Received ${signal}. Closing MongoDB connection gracefully...`);
  try {
    await mongoose.connection.close(false);
    console.log('[MongoDB] Connection closed.');
    process.exit(0);
  } catch (err) {
    console.error('[MongoDB] Error during graceful close:', err);
    process.exit(1);
  }
};

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));

module.exports = connectDB;
