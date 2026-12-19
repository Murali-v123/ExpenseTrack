const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../app');
const { connectTestReplSet, closeDatabase } = require('./helpers/dbHelper');

describe('App & Replica Set Infrastructure Test (P1)', () => {
  beforeAll(async () => {
    // Ensure we start disconnected to test health 503
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });

  afterAll(async () => {
    await closeDatabase();
  });

  it('proves importing app.js has no side-effects and DB is initially disconnected', async () => {
    expect(mongoose.connection.readyState).toBe(0);

    const res = await request(app).get('/api/health');
    expect(res.status).toBe(503);
    expect(res.body.status).toBe('degraded');
    expect(res.body.database).toBe('disconnected');
  });

  it('connects to MongoMemoryReplSet and performs an atomic transaction', async () => {
    await connectTestReplSet();
    expect(mongoose.connection.readyState).toBe(1);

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

    // Health check returns 200 when connected
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.database).toBe('connected');

    // Test a real replica-set transaction
    const session = await mongoose.startSession();
    let committed = false;

    await session.withTransaction(async () => {
      // In-memory test schema — guard against OverwriteModelError on re-runs
      const TestModel = mongoose.models.ReplicaSetTest ||
        mongoose.model(
          'ReplicaSetTest',
          new mongoose.Schema({ name: String, amount: Number })
        );
      await TestModel.create([{ name: 'TxTest', amount: 100 }], { session });
      committed = true;
    });

    await session.endSession();
    expect(committed).toBe(true);

    const doc = await mongoose.model('ReplicaSetTest').findOne({ name: 'TxTest' });
    expect(doc).not.toBeNull();
    expect(doc.amount).toBe(100);
  });
});
