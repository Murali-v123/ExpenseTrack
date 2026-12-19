#!/usr/bin/env node
/**
 * Isolated E2E Test Server (Phase 4.2 / 4.3)
 * Starts a local MongoMemoryReplSet + Express app on port 5055.
 * NEVER loads server/.env and NEVER connects to MongoDB Atlas.
 */
'use strict';

const path = require('path');
const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'e2e_isolated_test_secret_at_least_32_characters_long_safe';
process.env.CLIENT_URL = 'http://localhost:5175';

async function main() {
  const downloadDir = path.resolve(__dirname, '../.mongodb-binaries');
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
    binary: { version: '7.0.14', downloadDir },
  });

  await mongoose.connect(replSet.getUri(), {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 5000,
  });

  const { Expense } = require('../models/Expense');
  const { SavingsControl } = require('../models/SavingsControl');
  const { Category } = require('../models/Category');
  const Session = require('../models/Session');
  await Promise.all([
    Expense.syncIndexes(),
    SavingsControl.syncIndexes(),
    Category.syncIndexes(),
    Session.syncIndexes(),
  ]);

  const app = require('../app');
  const port = parseInt(process.env.E2E_PORT || '5055', 10);
  const server = app.listen(port, '127.0.0.1', () => {
    console.log(`[e2e-server] Ready on http://127.0.0.1:${port}`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await mongoose.connection.close(false).catch(() => {});
      await replSet.stop().catch(() => {});
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[e2e-server] Fatal:', err);
  process.exit(1);
});
