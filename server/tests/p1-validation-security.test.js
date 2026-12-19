const request = require('supertest');
const app = require('../app');
const { connectTestReplSet, clearDatabase, closeDatabase } = require('./helpers/dbHelper');
const { createUser, createAuthAgent, TEST_JWT_SECRET } = require('./helpers/authHelper');

describe('Phase 1.1 - Input Validation & NoSQL Injection Prevention', () => {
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

  it('rejects MongoDB operator keys ($) and dotted keys in body and query with 400', async () => {
    const user = await createUser();
    const { agent } = await createAuthAgent(app, user);

    const noSqlBody = await agent.post('/api/expenses').send({
      title: 'Coffee',
      amount: { $gt: 0 },
      category: 'Food',
      paymentMethod: 'UPI',
    });
    expect(noSqlBody.status).toBe(400);
    expect(noSqlBody.body.message).toMatch(/prohibited operator/i);

    const noSqlQuery = await agent.get('/api/expenses').query({ 'category[$ne]': 'Food' });
    expect([400]).toContain(noSqlQuery.status);

    const dottedKey = await agent.post('/api/expenses').send({
      title: 'Test',
      amount: 100,
      category: 'Food',
      paymentMethod: 'UPI',
      'user.role': 'admin',
    });
    expect(dottedKey.status).toBe(400);
  });

  it('validates route :id params with express-validator across modules', async () => {
    const user = await createUser();
    const { agent } = await createAuthAgent(app, user);

    const badExpenseId = await agent.get('/api/expenses/not-an-id');
    const badIncomeId = await agent.delete('/api/income/not-an-id');
    const badGoalId = await agent.get('/api/savings/goals/12345');
    const badCategoryId = await agent.delete('/api/categories/invalid');
    const badRecurringId = await agent.patch('/api/recurring/invalid/toggle');

    expect(badExpenseId.status).toBe(400);
    expect(badIncomeId.status).toBe(400);
    expect(badGoalId.status).toBe(400);
    expect(badCategoryId.status).toBe(400);
    expect(badRecurringId.status).toBe(400);
  });

  it('validates body and query payloads consistently via express-validator', async () => {
    const user = await createUser();
    const { agent } = await createAuthAgent(app, user);

    const badAmount = await agent.post('/api/expenses').send({
      title: 'Lunch',
      amount: '12.345',
      category: 'Food',
      paymentMethod: 'UPI',
    });
    expect(badAmount.status).toBe(400);

    const badMonth = await agent.get('/api/analytics/dashboard?month=13&year=2026');
    expect(badMonth.status).toBe(400);

    const badBudget = await agent.post('/api/budget').send({ month: 0, year: 2026, amount: 1000 });
    expect(badBudget.status).toBe(400);

    const badCsvType = await agent.get('/api/export/csv?type=invalid_type');
    expect(badCsvType.status).toBe(400);
  });
});
