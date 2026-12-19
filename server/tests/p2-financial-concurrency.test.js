const mongoose = require('mongoose');
const { connectTestReplSet, clearDatabase, closeDatabase } = require('./helpers/dbHelper');
const { createUser, TEST_JWT_SECRET } = require('./helpers/authHelper');
const savingsService = require('../services/savingsService');
const { processDueRecurringSchedules } = require('../services/recurringJob');
const { reconcileAllUsers } = require('../scripts/reconcile-savings');
const { Expense } = require('../models/Expense');
const { Recurring } = require('../models/Recurring');
const { Savings } = require('../models/Savings');
const { SavingsGoal } = require('../models/SavingsGoal');
const { SavingsControl } = require('../models/SavingsControl');

describe('Phase 2 & 3.2 - MongoDB Replica-Set Concurrency, Invariants & Reconciliation', () => {
  const originalSecret = process.env.JWT_SECRET;

  beforeAll(async () => {
    process.env.JWT_SECRET = TEST_JWT_SECRET;
    await connectTestReplSet();
    await Promise.all([
      Expense.syncIndexes(),
      SavingsControl.syncIndexes(),
    ]);
  });

  afterEach(async () => {
    await clearDatabase();
  });

  afterAll(async () => {
    await closeDatabase();
    process.env.JWT_SECRET = originalSecret;
  });

  it('prevents overdraft under simultaneous parallel withdrawals (Promise.all)', async () => {
    const user = await createUser();
    await savingsService.recordDeposit(user._id, { amount: 1000 });

    // Fire 5 simultaneous withdrawals of 400 each (2000 total requested vs 1000 balance)
    const results = await Promise.allSettled(
      Array.from({ length: 5 }, (_, idx) =>
        savingsService.recordWithdrawal(user._id, { amount: 400, note: `Concurrent #${idx}` })
      )
    );

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const summary = await savingsService.getSummary(user._id);

    expect(fulfilled.length).toBeLessThanOrEqual(2);
    expect(summary.totalPaise).toBeGreaterThanOrEqual(0);
    expect(summary.totalPaise).toBe(100000 - fulfilled.length * 40000);
    expect(summary.inconsistent).toBe(false);
  });

  it('preserves goal-allocated funds against general savings withdrawal and handles simultaneous deposits', async () => {
    const user = await createUser();
    const goal = await SavingsGoal.create({
      userId: user._id,
      name: 'Laptop',
      targetAmount: 5000,
      currentAmount: 0,
    });

    // Simultaneous deposits: 3x 200 general + 2x 300 goal = 1200 total (600 general, 600 goal)
    const deposits = await Promise.allSettled([
      savingsService.recordDeposit(user._id, { amount: 200 }),
      savingsService.recordDeposit(user._id, { amount: 200 }),
      savingsService.recordDeposit(user._id, { amount: 200 }),
      savingsService.recordDeposit(user._id, { amount: 300, goalId: goal._id }),
      savingsService.recordDeposit(user._id, { amount: 300, goalId: goal._id }),
    ]);
    expect(deposits.every((r) => r.status === 'fulfilled')).toBe(true);

    const summary = await savingsService.getSummary(user._id);
    expect(summary.balance).toBe(1200);
    expect(summary.totalGoalAllocated).toBe(600);
    expect(summary.generalSavings).toBe(600);

    // Attempting general withdrawal of 700 must fail (cannot dip into goal-allocated 600)
    await expect(
      savingsService.recordWithdrawal(user._id, { amount: 700 })
    ).rejects.toThrow(/Insufficient unallocated savings/);
  });

  it('handles concurrent first-time getOrCreateControl calls safely without E11000 failure', async () => {
    const user = await createUser();
    await Savings.create({ userId: user._id, amount: 500, type: 'deposit', note: 'Legacy' });

    const controls = await Promise.all(
      Array.from({ length: 6 }, () => savingsService.getOrCreateControl(user._id))
    );

    expect(controls).toHaveLength(6);
    controls.forEach((c) => expect(c.totalPaise).toBe(50000));
    const count = await SavingsControl.countDocuments({ userId: user._id });
    expect(count).toBe(1);
  });

  it('prevents duplicate expenses when concurrent recurring workers run, and allows multiple ordinary expenses', async () => {
    const user = await createUser({ timezone: 'Asia/Kolkata' });

    // 1. Multiple ordinary expenses (recurringId: null) must NOT collide under partial unique index
    await Expense.create({
      userId: user._id,
      title: 'Coffee 1',
      amount: 50,
      category: 'Food',
      paymentMethod: 'UPI',
    });
    await Expense.create({
      userId: user._id,
      title: 'Coffee 2',
      amount: 60,
      category: 'Food',
      paymentMethod: 'Cash',
    });
    expect(await Expense.countDocuments({ userId: user._id })).toBe(2);

    // 2. Concurrent recurring workers running simultaneously on a due schedule produce exactly 1 expense
    const jan31 = new Date('2025-01-31T04:00:00.000Z');
    const schedule = await Recurring.create({
      userId: user._id,
      title: 'Internet Bill',
      amount: 999,
      category: 'Bills',
      paymentMethod: 'UPI',
      frequency: 'monthly',
      startDate: jan31,
      anchorDay: 31,
      nextDueDate: jan31,
      status: 'active',
    });

    await Promise.all([
      processDueRecurringSchedules(),
      processDueRecurringSchedules(),
      processDueRecurringSchedules(),
    ]);

    const recurringExpenses = await Expense.find({ userId: user._id, recurringId: schedule._id });
    expect(recurringExpenses).toHaveLength(1);
    expect(recurringExpenses[0].recurringCycleDay).toBe('2025-01-31');

    const updated = await Recurring.findById(schedule._id);
    expect(updated.nextDueDate.toISOString().startsWith('2025-02-28')).toBe(true);
  });

  it('detects ledger drift and preserves negative balances without clamping in reconcileAllUsers', async () => {
    const user = await createUser();
    await Savings.create({ userId: user._id, amount: 100, type: 'deposit' });
    await Savings.create({ userId: user._id, amount: 250, type: 'withdrawal' });
    await SavingsControl.create({ userId: user._id, totalPaise: 10000, allocatedPaise: 0 });

    const dryReport = await reconcileAllUsers({ fix: false, logger: { warn: () => {} } });
    expect(dryReport.totalDiscrepancies).toBeGreaterThanOrEqual(2);

    await reconcileAllUsers({ fix: true, logger: { warn: () => {} } });
    const control = await SavingsControl.findOne({ userId: user._id });
    expect(control.totalPaise).toBe(-15000); // Preserved negative paise, NOT clamped to 0!
    expect(control.inconsistent).toBe(true);

    // Withdrawals are blocked while inconsistent
    await expect(
      savingsService.recordWithdrawal(user._id, { amount: 10 })
    ).rejects.toThrow(/inconsistent/i);
  });
});
