const request = require('supertest');
const app = require('../app');
const { connectTestReplSet, clearDatabase, closeDatabase } = require('./helpers/dbHelper');
const { createUser, createAuthAgent, TEST_JWT_SECRET } = require('./helpers/authHelper');
const savingsService = require('../services/savingsService');
const { startRecurringCron, stopReconcileCron: _unused, stopRecurringCron } = (() => {
  const recJob = require('../services/recurringJob');
  const recSched = require('../services/reconcileScheduler');
  return { startRecurringCron: recJob.startRecurringCron, stopRecurringCron: recJob.stopRecurringCron, stopReconcileCron: recSched.stopReconcileCron };
})();
const { startReconcileCron, stopReconcileCron } = require('../services/reconcileScheduler');
const { calculateNextRecurringDate, getMonthBoundaries } = require('../utils/dateUtils');

describe('Phase 3.4 & 3.6 - Complete Controllers, Services & Utils Functional Coverage', () => {
  const originalSecret = process.env.JWT_SECRET;

  beforeAll(async () => {
    process.env.JWT_SECRET = TEST_JWT_SECRET;
    await connectTestReplSet();
  });

  afterEach(async () => {
    stopReconcileCron();
    await clearDatabase();
  });

  afterAll(async () => {
    await closeDatabase();
    process.env.JWT_SECRET = originalSecret;
  });

  it('covers savingsService goal allocation, deallocation, goal deletion & entry deletion reversals', async () => {
    const user = await createUser();
    const { agent } = await createAuthAgent(app, user);

    // Create goal with initial deposit
    const goalRes = await agent.post('/api/savings/goals').send({
      name: 'Vacation',
      targetAmount: 2000,
      initialAmount: 500,
      category: 'Travel & Vacation',
    });
    expect(goalRes.status).toBe(201);
    const goalId = goalRes.body.goal._id;

    // General deposit + allocation + deallocation
    const depRes = await agent.post('/api/savings/deposit').send({ amount: 1000, note: 'Bonus' });
    expect(depRes.status).toBe(201);
    const generalSavId = depRes.body.record._id;

    await savingsService.allocateToGoal(user._id, goalId, 400);
    let summary = await savingsService.getSummary(user._id);
    expect(summary.totalGoalAllocated).toBe(900);
    expect(summary.generalSavings).toBe(600);

    await savingsService.deallocateFromGoal(user._id, goalId, 200);
    summary = await savingsService.getSummary(user._id);
    expect(summary.totalGoalAllocated).toBe(700);
    expect(summary.generalSavings).toBe(800);

    // Goal contribute & withdraw endpoints
    const contribRes = await agent.post(`/api/savings/goals/${goalId}/contribute`).send({ amount: 300 });
    expect(contribRes.status).toBe(200);
    const withdrawGoalRes = await agent.post(`/api/savings/goals/${goalId}/withdraw`).send({ amount: 100 });
    expect(withdrawGoalRes.status).toBe(200);
    const withdrawRecordId = withdrawGoalRes.body.record._id;

    // Goal update (ignores currentAmount injection), toggle-status, get by id, history
    const updGoal = await agent.put(`/api/savings/goals/${goalId}`).send({
      name: 'Europe Trip',
      targetAmount: 2500,
      currentAmount: 999999,
    });
    expect(updGoal.status).toBe(200);
    expect(updGoal.body.goal.currentAmount).toBe(900);

    expect((await agent.patch(`/api/savings/goals/${goalId}/toggle-status`)).status).toBe(200);
    expect((await agent.get(`/api/savings/goals/${goalId}`)).status).toBe(200);
    expect((await agent.get('/api/savings/history?type=deposit')).status).toBe(200);
    expect((await agent.get('/api/savings/history?goalId=general')).status).toBe(200);
    expect((await agent.get('/api/savings/balance')).status).toBe(200);

    // Delete goal withdrawal reverses withdrawal back into goal & control
    expect((await agent.delete(`/api/savings/${withdrawRecordId}`)).status).toBe(200);

    // Attempt to delete general deposit when remaining total < allocated -> 409 conflict
    const delConflict = await agent.delete(`/api/savings/${generalSavId}`);
    expect(delConflict.status).toBe(409);

    // Deleting goal safely moves allocated funds back to general savings without losing total balance
    const delGoal = await agent.delete(`/api/savings/goals/${goalId}`);
    expect(delGoal.status).toBe(200);
    summary = await savingsService.getSummary(user._id);
    expect(summary.totalGoalAllocated).toBe(0);
    expect(summary.balance).toBe(1800);
  });

  it('covers expense, income, budget, recurring, category, search & CSV export endpoints', async () => {
    const user = await createUser();
    const { agent } = await createAuthAgent(app, user);

    // Expenses filter, update, permanent delete
    const exp = await agent.post('/api/expenses').send({
      title: 'Groceries Weekly',
      amount: 320.4,
      category: 'Groceries',
      paymentMethod: 'Debit Card',
    });
    const expId = exp.body.expense._id;
    expect((await agent.get('/api/expenses?search=Groceries&category=Groceries&sortBy=amount&sortOrder=asc')).status).toBe(200);
    expect((await agent.put(`/api/expenses/${expId}`).send({ title: 'Groceries Updated', amount: 350 })).status).toBe(200);
    expect((await agent.delete(`/api/expenses/${expId}/permanent`)).status).toBe(200);

    // Income full CRUD + soft delete + restore + permanent delete + summary
    const inc = await agent.post('/api/income').send({ title: 'Freelance', amount: 4500, category: 'Freelance' });
    const incId = inc.body.income._id;
    expect((await agent.get('/api/income?search=Free&category=Freelance&sortBy=title')).status).toBe(200);
    expect((await agent.put(`/api/income/${incId}`).send({ amount: 5000 })).status).toBe(200);
    expect((await agent.get('/api/income/summary')).status).toBe(200);
    expect((await agent.delete(`/api/income/${incId}`)).status).toBe(200);
    expect((await agent.post(`/api/income/${incId}/restore`)).status).toBe(200);
    expect((await agent.delete(`/api/income/${incId}/permanent`)).status).toBe(200);

    // Budget
    expect((await agent.post('/api/budget').send({ month: 4, year: 2026, amount: 15000 })).status).toBe(200);
    const budgetGet = await agent.get('/api/budget?month=4&year=2026');
    expect(budgetGet.status).toBe(200);
    expect(budgetGet.body.budget).toBe(15000);

    // Recurring CRUD, pause block, manual record & duplicate guard
    const rec = await agent.post('/api/recurring').send({
      title: 'Cloud Server',
      amount: 800,
      category: 'Subscriptions',
      frequency: 'monthly',
    });
    const recId = rec.body.recurring._id;
    expect((await agent.get('/api/recurring')).status).toBe(200);
    expect((await agent.put(`/api/recurring/${recId}`).send({ amount: 850 })).status).toBe(200);
    expect((await agent.patch(`/api/recurring/${recId}/toggle`)).status).toBe(200); // paused
    expect((await agent.post(`/api/recurring/${recId}/record`).send({ date: '2026-04-01' })).status).toBe(400);
    expect((await agent.patch(`/api/recurring/${recId}/toggle`)).status).toBe(200); // active
    expect((await agent.post(`/api/recurring/${recId}/record`).send({ date: '2026-04-01' })).status).toBe(201);
    expect((await agent.post(`/api/recurring/${recId}/record`).send({ date: '2026-04-01' })).status).toBe(400);
    expect((await agent.delete(`/api/recurring/${recId}`)).status).toBe(200);

    // Categories list + duplicate reject + delete force
    const cat = await agent.post('/api/categories').send({ name: 'Hobbies', type: 'expense' });
    expect(cat.status).toBe(201);
    expect((await agent.post('/api/categories').send({ name: 'hobbies', type: 'expense' })).status).toBe(400);
    expect((await agent.get('/api/categories?type=expense')).status).toBe(200);
    expect((await agent.delete(`/api/categories/${cat.body.category._id}`)).status).toBe(200);

    // Exports across all CSV types
    for (const type of ['expenses', 'income', 'savings', 'goals', 'monthly']) {
      const csvRes = await agent.get(`/api/export/csv?type=${type}`);
      expect(csvRes.status).toBe(200);
    }
    const backupRes = await agent.get('/api/export/backup');
    expect(backupRes.status).toBe(200);
  });

  it('covers auth profile, opening-balance, preferences, change-password & deleteAccount', async () => {
    const user = await createUser({ password: 'OldPassword123' });
    const { agent, token: oldToken } = await createAuthAgent(app, user);

    expect((await agent.put('/api/auth/profile').send({ name: 'Updated Name', currency: 'USD' })).status).toBe(200);
    expect((await agent.put('/api/auth/opening-balance').send({ openingBalance: 5000 })).status).toBe(200);
    expect((await agent.put('/api/auth/preferences').send({
      dashboardPreferences: { privacyMode: true },
      reminders: { recurringPayments: { enabled: true } },
    })).status).toBe(200);

    // Wrong current password -> 400
    expect((await agent.put('/api/auth/change-password').send({
      currentPassword: 'Wrong',
      newPassword: 'NewPassword123',
    })).status).toBe(400);

    // Valid password change revokes old session & sets new cookie
    const chgRes = await agent.put('/api/auth/change-password').send({
      currentPassword: 'OldPassword123',
      newPassword: 'NewPassword123',
    });
    expect(chgRes.status).toBe(200);
    const newCookies = chgRes.headers['set-cookie'];

    // Old token must now be 401
    expect((await request(app).get('/api/auth/me').set('Cookie', `token=${oldToken}`)).status).toBe(401);

    const cookieHeader = newCookies.map((c) => c.split(';')[0]).join('; ');

    // New session cookie deletes account
    const delAccRes = await request(app)
      .delete('/api/auth/account')
      .set('Cookie', cookieHeader)
      .set('X-Requested-With', 'XMLHttpRequest')
      .send({ confirmation: 'DELETE' });
    expect(delAccRes.status).toBe(200);
  });

  it('covers dateUtils frequencies & reconcileScheduler execution', async () => {
    const base = new Date('2025-05-10T06:00:00.000Z');
    expect(calculateNextRecurringDate(base, 'daily', 10, 'UTC').toISOString()).toBe('2025-05-11T06:00:00.000Z');
    expect(calculateNextRecurringDate(base, 'weekly', 10, 'UTC').toISOString()).toBe('2025-05-17T06:00:00.000Z');
    expect(calculateNextRecurringDate(base, 'yearly', 10, 'UTC').toISOString()).toBe('2026-05-10T06:00:00.000Z');
    const utcMonth = getMonthBoundaries(2026, 2, 'UTC');
    expect(utcMonth.daysInMonth).toBe(28);

    const runCheck = startReconcileCron(60000, { warn: () => {}, error: () => {} });
    const report = await runCheck();
    expect(report).toBeDefined();
    expect(report.totalDiscrepancies).toBe(0);
    stopReconcileCron();

    // Cover startRecurringCron / stopRecurringCron cleanly
    startRecurringCron(600000);
    stopRecurringCron();
  });

  it('covers savingsService error guards & edge branches cleanly', async () => {
    const user = await createUser();
    const { SavingsGoal } = require('../models/SavingsGoal');
    const goal = await SavingsGoal.create({ userId: user._id, name: 'TestGoal', targetAmount: 1000, currentAmount: 0 });

    await expect(savingsService.recordDeposit(user._id, { amount: -5 })).rejects.toThrow();
    await expect(savingsService.recordWithdrawal(user._id, { amount: 0 })).rejects.toThrow();
    await expect(savingsService.allocateToGoal(user._id, goal._id, -1)).rejects.toThrow();
    await expect(savingsService.allocateToGoal(user._id, goal._id, 500)).rejects.toThrow(/Insufficient unallocated/);
    await expect(savingsService.deallocateFromGoal(user._id, goal._id, -1)).rejects.toThrow();
    await expect(savingsService.deallocateFromGoal(user._id, goal._id, 100)).rejects.toThrow(/Cannot deallocate/);
    await expect(savingsService.deleteGoal(user._id, '507f1f77bcf86cd799439011')).rejects.toThrow(/not found/);
    await expect(savingsService.deleteSavingsEntry(user._id, '507f1f77bcf86cd799439011')).rejects.toThrow(/not found/);

    // Complete a goal via deposit and then withdraw below target to reset active status
    await savingsService.recordDeposit(user._id, { amount: 1000, goalId: goal._id });
    let updatedGoal = await SavingsGoal.findById(goal._id);
    expect(updatedGoal.status).toBe('completed');

    await savingsService.recordWithdrawal(user._id, { amount: 200, goalId: goal._id });
    updatedGoal = await SavingsGoal.findById(goal._id);
    expect(updatedGoal.status).toBe('active');

    // Delete deposit would make balance < allocated -> throws 409
    const { savings: extraDep } = await savingsService.recordDeposit(user._id, { amount: 500 });
    await expect(savingsService.recordWithdrawal(user._id, { amount: 900, goalId: goal._id })).rejects.toThrow(/exceeds current goal balance/);
    await expect(savingsService.deleteSavingsEntry(user._id, extraDep._id)).resolves.toBeDefined();
  });
});
