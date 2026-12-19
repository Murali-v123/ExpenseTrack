const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../app');
const { connectTestReplSet, clearDatabase, closeDatabase } = require('./helpers/dbHelper');
const { createUser, createAuthAgent, TEST_JWT_SECRET } = require('./helpers/authHelper');

describe('Phase 3.3 & 3.4 - Complete Route-Level Auth, Ownership Isolation & CRUD Integration', () => {
  const originalSecret = process.env.JWT_SECRET;

  beforeAll(async () => {
    process.env.JWT_SECRET = TEST_JWT_SECRET;
    await connectTestReplSet();
  });

  afterEach(async () => {
    await clearDatabase();
  });

  afterAll(async () => {
    await closeDatabase();
    process.env.JWT_SECRET = originalSecret;
  });

  it('requires authentication (401) across all protected endpoints', async () => {
    const endpoints = [
      ['get', '/api/expenses'],
      ['get', '/api/income'],
      ['get', '/api/savings/balance'],
      ['get', '/api/savings/goals'],
      ['get', '/api/budget'],
      ['get', '/api/analytics/dashboard'],
      ['get', '/api/calendar'],
      ['get', '/api/categories'],
      ['get', '/api/recurring'],
      ['get', '/api/search'],
      ['get', '/api/export/csv'],
      ['get', '/api/export/backup'],
    ];

    for (const [method, url] of endpoints) {
      const res = await request(app)[method](url);
      expect(res.status).toBe(401);
    }
  });

  it('enforces strict multi-tenant isolation between User A and User B across all resources', async () => {
    const userA = await createUser({ email: 'usera@example.com' });
    const userB = await createUser({ email: 'userb@example.com' });
    const { agent: agentA } = await createAuthAgent(app, userA);
    const { agent: agentB } = await createAuthAgent(app, userB);

    // User A creates records across modules
    const expA = await agentA.post('/api/expenses').send({
      title: 'User A Private Expense',
      amount: 450,
      category: 'Food',
      paymentMethod: 'UPI',
    });
    expect(expA.status).toBe(201);
    const expId = expA.body.expense._id;

    const incA = await agentA.post('/api/income').send({
      title: 'User A Salary',
      amount: 10000,
      category: 'Salary',
    });
    expect(incA.status).toBe(201);
    const incId = incA.body.income._id;

    const goalA = await agentA.post('/api/savings/goals').send({
      name: 'User A Secret Goal',
      targetAmount: 5000,
      initialAmount: 1000,
    });
    expect(goalA.status).toBe(201);
    const goalId = goalA.body.goal._id;

    const savA = await agentA.post('/api/savings/deposit').send({
      amount: 500,
      note: 'User A Deposit',
    });
    expect(savA.status).toBe(201);
    const savId = savA.body.record._id;

    const catA = await agentA.post('/api/categories').send({
      name: 'UserACat',
      type: 'expense',
    });
    expect(catA.status).toBe(201);
    const catId = catA.body.category._id;

    const recA = await agentA.post('/api/recurring').send({
      title: 'User A Rent',
      amount: 5000,
      category: 'Bills',
      frequency: 'monthly',
    });
    expect(recA.status).toBe(201);
    const recId = recA.body.recurring._id;

    // User B tries to read/modify/delete User A's resources -> all must return 404 (not found / isolated)
    expect((await agentB.get(`/api/expenses/${expId}`)).status).toBe(404);
    expect((await agentB.put(`/api/expenses/${expId}`).send({ title: 'Hacked' })).status).toBe(404);
    expect((await agentB.delete(`/api/expenses/${expId}`)).status).toBe(404);
    expect((await agentB.put(`/api/income/${incId}`).send({ title: 'Hacked' })).status).toBe(404);
    expect((await agentB.delete(`/api/income/${incId}`)).status).toBe(404);
    expect((await agentB.get(`/api/savings/goals/${goalId}`)).status).toBe(404);
    expect((await agentB.post(`/api/savings/goals/${goalId}/withdraw`).send({ amount: 100 })).status).toBe(404);
    expect((await agentB.delete(`/api/savings/goals/${goalId}`)).status).toBe(404);
    expect((await agentB.delete(`/api/savings/${savId}`)).status).toBe(404);
    expect((await agentB.put(`/api/categories/${catId}`).send({ name: 'Hacked' })).status).toBe(404);
    expect((await agentB.delete(`/api/categories/${catId}`)).status).toBe(404);
    expect((await agentB.put(`/api/recurring/${recId}`).send({ title: 'Hacked' })).status).toBe(404);
    expect((await agentB.delete(`/api/recurring/${recId}`)).status).toBe(404);

    // User B search, calendar, and backup must contain ZERO of User A's records
    const searchB = await agentB.get('/api/search?q=User');
    expect(searchB.status).toBe(200);
    expect(searchB.body.totalCount).toBe(0);

    const backupB = await agentB.get('/api/export/backup');
    expect(backupB.status).toBe(200);
    expect(backupB.body.data.expenses).toHaveLength(0);
    expect(backupB.body.data.incomes).toHaveLength(0);
    expect(backupB.body.data.savings).toHaveLength(0);
  });

  it('exercises full CRUD, soft-delete/restore, calendar, search, CSV export & category rename cascade', async () => {
    const user = await createUser();
    const { agent } = await createAuthAgent(app, user);

    // Category create + expense + rename cascade
    const cat = await agent.post('/api/categories').send({ name: 'Dining', type: 'expense' });
    expect(cat.status).toBe(201);

    const exp = await agent.post('/api/expenses').send({
      title: 'Team Dinner',
      amount: 1250.5,
      category: 'Dining',
      paymentMethod: 'Credit Card',
      notes: '=SUM(1,2)', // tests CSV sanitization downstream
    });
    expect(exp.status).toBe(201);
    const expId = exp.body.expense._id;

    // Delete in-use category without force -> 409 conflict
    const delCatConflict = await agent.delete(`/api/categories/${cat.body.category._id}`);
    expect(delCatConflict.status).toBe(409);

    // Rename category -> cascades to expense
    const renameCat = await agent.put(`/api/categories/${cat.body.category._id}`).send({ name: 'Dining Out' });
    expect(renameCat.status).toBe(200);
    const expAfterRename = await agent.get(`/api/expenses/${expId}`);
    expect(expAfterRename.body.expense.category).toBe('Dining Out');

    // Soft-delete expense -> restore -> permanent delete
    expect((await agent.delete(`/api/expenses/${expId}`)).status).toBe(200);
    expect((await agent.get(`/api/expenses/${expId}`)).status).toBe(404);
    expect((await agent.post(`/api/expenses/${expId}/restore`)).status).toBe(200);
    expect((await agent.get(`/api/expenses/${expId}`)).status).toBe(200);

    // Calendar, detailed analytics, search & CSV export
    const cal = await agent.get('/api/calendar');
    expect(cal.status).toBe(200);
    expect(cal.body.summary.totalExpenses).toBe(1250.5);

    const detailed = await agent.get('/api/analytics/detailed');
    expect(detailed.status).toBe(200);

    const search = await agent.get('/api/search?q=Dinner');
    expect(search.status).toBe(200);
    expect(search.body.transactions.length).toBeGreaterThanOrEqual(1);

    const csv = await agent.get('/api/export/csv?type=expenses');
    expect(csv.status).toBe(200);
    expect(csv.text).toContain('"\'=SUM(1,2)"');
  });

  it('handles nonexistent MongoDB IDs cleanly with 404 across endpoints', async () => {
    const user = await createUser();
    const { agent } = await createAuthAgent(app, user);
    const missingId = new mongoose.Types.ObjectId().toString();

    expect((await agent.get(`/api/expenses/${missingId}`)).status).toBe(404);
    expect((await agent.put(`/api/income/${missingId}`).send({ title: 'X' })).status).toBe(404);
    expect((await agent.get(`/api/savings/goals/${missingId}`)).status).toBe(404);
    expect((await agent.delete(`/api/savings/${missingId}`)).status).toBe(404);
    expect((await agent.delete(`/api/recurring/${missingId}`)).status).toBe(404);
  });
});
