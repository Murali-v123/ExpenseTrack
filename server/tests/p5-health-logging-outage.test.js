const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../app');
const { connectTestReplSet, closeDatabase } = require('./helpers/dbHelper');
const { TEST_JWT_SECRET } = require('./helpers/authHelper');
const { Expense } = require('../models/Expense');
const { SavingsControl } = require('../models/SavingsControl');
const { Category } = require('../models/Category');
const Session = require('../models/Session');

describe('Phase 5 - Health Endpoint, Index Diagnostics, Request IDs & DB Outage Guard', () => {
  const originalSecret = process.env.JWT_SECRET;

  beforeAll(async () => {
    process.env.JWT_SECRET = TEST_JWT_SECRET;
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });

  afterAll(async () => {
    await closeDatabase();
    process.env.JWT_SECRET = originalSecret;
  });

  it('returns 503 on /api/health and operational routes when DB is disconnected, with X-Request-Id', async () => {
    const healthRes = await request(app).get('/api/health');
    expect(healthRes.status).toBe(503);
    expect(healthRes.body.database).toBe('disconnected');
    expect(healthRes.headers['x-request-id']).toBeDefined();

    const apiRes = await request(app).get('/api/expenses');
    expect(apiRes.status).toBe(503);
    expect(apiRes.body.message).toMatch(/Database temporarily unavailable/);
    expect(apiRes.body.requestId).toBeDefined();
  });

  it('returns 200 on /api/health with real ping and verified critical indexes when connected', async () => {
    await connectTestReplSet();
    await Promise.all([
      Expense.syncIndexes(),
      SavingsControl.syncIndexes(),
      Category.syncIndexes(),
      Session.syncIndexes(),
    ]);

    const healthRes = await request(app).get('/api/health');
    expect(healthRes.status).toBe(200);
    expect(healthRes.body.database).toBe('connected');
    expect(healthRes.body.indexes).toBeDefined();
    expect(healthRes.body.indexes.recurringPartialUniqueIndex).toBe(true);
    expect(healthRes.body.indexes.savingsControlUniqueIndex).toBe(true);
    expect(healthRes.body.indexes.categoryUniqueIndex).toBe(true);
    expect(healthRes.body.indexes.sessionJtiUniqueIndex).toBe(true);
    expect(healthRes.body.degradedFeatures).toEqual([]);
  });
});
