const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../app');
const { connectTestReplSet, clearDatabase, closeDatabase } = require('./helpers/dbHelper');
const { createUser, createAuthAgent, TEST_JWT_SECRET } = require('./helpers/authHelper');
const { Expense } = require('../models/Expense');
const { Income } = require('../models/Income');
const { Savings } = require('../models/Savings');
const { SavingsGoal } = require('../models/SavingsGoal');
const { SavingsControl } = require('../models/SavingsControl');

describe('Phase 2.7 - Atomic Backup & Restore Safety (Transactions, Rollback & Validation)', () => {
  const originalSecret = process.env.JWT_SECRET;

  beforeAll(async () => {
    process.env.JWT_SECRET = TEST_SECRET = TEST_JWT_SECRET;
    await connectTestReplSet();
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await clearDatabase();
  });

  afterAll(async () => {
    await closeDatabase();
    process.env.JWT_SECRET = originalSecret;
  });

  it('rejects missing/non-boolean confirmOverwrite and invalid backup structures before touching DB', async () => {
    const user = await createUser();
    const { agent } = await createAuthAgent(app, user);
    await Expense.create({
      userId: user._id,
      title: 'Existing',
      amount: 100,
      category: 'Food',
      paymentMethod: 'UPI',
    });

    const missingConfirm = await agent.post('/api/export/restore').send({ data: {} });
    const stringConfirm = await agent.post('/api/export/restore').send({ confirmOverwrite: 'true', data: {} });
    const badWithdrawals = await agent.post('/api/export/restore').send({
      confirmOverwrite: true,
      data: {
        savings: [
          { amount: 100, type: 'deposit' },
          { amount: 500, type: 'withdrawal' },
        ],
      },
    });
    const overAllocatedGoals = await agent.post('/api/export/restore').send({
      confirmOverwrite: true,
      data: {
        savings: [{ amount: 200, type: 'deposit' }],
        goals: [{ name: 'Car', targetAmount: 1000, currentAmount: 500 }],
      },
    });
    const brokenGoalRef = await agent.post('/api/export/restore').send({
      confirmOverwrite: true,
      data: {
        savings: [{ amount: 200, type: 'deposit', goalId: '507f1f77bcf86cd799439011' }],
      },
    });

    expect(missingConfirm.status).toBe(400);
    expect(stringConfirm.status).toBe(400);
    expect(badWithdrawals.status).toBe(400);
    expect(badWithdrawals.body.message).toMatch(/withdrawals.*exceed deposits/i);
    expect(overAllocatedGoals.status).toBe(400);
    expect(overAllocatedGoals.body.message).toMatch(/allocated.*exceed net savings/i);
    expect(brokenGoalRef.status).toBe(400);
    expect(brokenGoalRef.body.message).toMatch(/missing goalId/i);

    // Existing record completely untouched
    expect(await Expense.countDocuments({ userId: user._id })).toBe(1);
  });

  it('fails closed with 503 when MongoDB transactions are unavailable (no non-transactional fallback)', async () => {
    const user = await createUser();
    const { agent } = await createAuthAgent(app, user);
    await Expense.create({
      userId: user._id,
      title: 'Original Expense',
      amount: 500,
      category: 'Food',
      paymentMethod: 'UPI',
    });

    const fakeSession = {
      client: { topology: { description: { type: 'Single' } } },
      endSession: jest.fn().mockResolvedValue(undefined),
    };
    jest.spyOn(mongoose, 'startSession').mockResolvedValueOnce(fakeSession);

    const res = await agent.post('/api/export/restore').send({
      confirmOverwrite: true,
      data: {
        expenses: [{ title: 'New Expense', amount: 100, category: 'Food', paymentMethod: 'UPI' }],
      },
    });

    expect(res.status).toBe(503);
    expect(res.body.message).toMatch(/replica set transactions/i);
    const existing = await Expense.find({ userId: user._id });
    expect(existing).toHaveLength(1);
    expect(existing[0].title).toBe('Original Expense');
  });

  it('rolls back all deletes and inserts cleanly on mid-restore failure', async () => {
    const user = await createUser();
    const { agent } = await createAuthAgent(app, user);
    await Expense.create({
      userId: user._id,
      title: 'Surviving Expense',
      amount: 750,
      category: 'Bills',
      paymentMethod: 'UPI',
    });
    await Income.create({
      userId: user._id,
      title: 'Surviving Income',
      amount: 2000,
      category: 'Salary',
    });

    // Simulate mid-restore failure after deleteMany when Savings.insertMany runs
    jest.spyOn(Savings, 'insertMany').mockRejectedValueOnce(new Error('Simulated mid-restore DB crash'));

    const res = await agent.post('/api/export/restore').send({
      confirmOverwrite: true,
      data: {
        expenses: [{ title: 'Should Rollback', amount: 50, category: 'Food', paymentMethod: 'Cash' }],
        savings: [{ amount: 300, type: 'deposit' }],
      },
    });

    expect(res.status).toBe(500);
    const survivingExpenses = await Expense.find({ userId: user._id });
    const survivingIncomes = await Income.find({ userId: user._id });
    expect(survivingExpenses).toHaveLength(1);
    expect(survivingExpenses[0].title).toBe('Surviving Expense');
    expect(survivingIncomes).toHaveLength(1);
    expect(survivingIncomes[0].title).toBe('Surviving Income');
  });

  it('atomically restores full backup, remaps goalId/recurringId, and rebuilds SavingsControl in paise', async () => {
    const user = await createUser();
    const { agent } = await createAuthAgent(app, user);

    const oldGoalId = new mongoose.Types.ObjectId().toString();
    const oldRecId = new mongoose.Types.ObjectId().toString();

    const res = await agent.post('/api/export/restore').send({
      confirmOverwrite: true,
      data: {
        goals: [
          { _id: oldGoalId, name: 'Emergency Fund', targetAmount: 10000, currentAmount: 1500.5 },
        ],
        recurring: [
          { _id: oldRecId, title: 'Gym', amount: 1200, category: 'Healthcare', frequency: 'monthly' },
        ],
        expenses: [
          { title: 'Gym Jan', amount: 1200, category: 'Healthcare', paymentMethod: 'UPI', recurringId: oldRecId },
        ],
        incomes: [
          { title: 'Salary', amount: 50000, category: 'Salary' },
        ],
        savings: [
          { amount: 2500.75, type: 'deposit', goalId: oldGoalId },
          { amount: 500.25, type: 'withdrawal' },
        ],
        budgets: [{ month: 3, year: 2026, amount: 25000 }],
        categories: [{ name: 'Pets', type: 'expense' }],
      },
    });

    expect(res.status).toBe(200);
    expect(res.body.summary.expenses).toBe(1);
    expect(res.body.summary.goals).toBe(1);

    const restoredGoal = await SavingsGoal.findOne({ userId: user._id });
    const restoredSaving = await Savings.findOne({ userId: user._id, type: 'deposit' });
    expect(String(restoredSaving.goalId)).toBe(String(restoredGoal._id));
    expect(String(restoredGoal._id)).not.toBe(oldGoalId);

    const control = await SavingsControl.findOne({ userId: user._id });
    expect(control.totalPaise).toBe(200050); // 2500.75 - 500.25 = 2000.50
    expect(control.allocatedPaise).toBe(150050);
    expect(control.inconsistent).toBe(false);
  });
});
