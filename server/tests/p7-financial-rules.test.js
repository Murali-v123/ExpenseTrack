const request = require('supertest');
const app = require('../app');
const { connectTestReplSet, clearDatabase, closeDatabase } = require('./helpers/dbHelper');
const { createUser, createAuthAgent, TEST_JWT_SECRET } = require('./helpers/authHelper');
const {
  getMonthBoundaries,
  calculateNextRecurringDate,
  getZonedDateString,
} = require('../utils/dateUtils');
const { validateAmount, sanitizeCsvCell, toPaise, fromPaise } = require('../utils/money');
const savingsService = require('../services/savingsService');

describe('Phase 2 & 3 - Real Financial Rules, Dashboard Balances, Money & Timezone', () => {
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

  describe('Real Dashboard Available Balance & Deficit Behavior (No Clamping)', () => {
    it('returns authentic negative availableBalance, negative remainingBudget, and negative netSavings via real API', async () => {
      const user = await createUser({ timezone: 'Asia/Kolkata' });
      const { agent } = await createAuthAgent(app, user);

      const now = new Date();
      const month = now.getUTCMonth() + 1;
      const year = now.getUTCFullYear();
      const txDate = new Date(Date.UTC(year, month - 1, 15, 6, 0, 0)).toISOString();

      await agent.post('/api/income').send({
        title: 'Part-time Salary',
        amount: 5000.25,
        category: 'Salary',
        date: txDate,
      });

      await agent.post('/api/expenses').send({
        title: 'Emergency Repair',
        amount: 8000.5,
        category: 'Bills',
        paymentMethod: 'UPI',
        date: txDate,
      });

      await agent.post('/api/budget').send({
        month,
        year,
        amount: 6000,
      });

      // Deposit 2000 then withdraw 2500 across two months or same month:
      // Make two deposits of 1500 (3000), then in target month deposit 500 and withdraw 1200 -> monthly netSavings = -700!
      const priorMonthDate = new Date(Date.UTC(year, month - 2, 10, 6, 0, 0)).toISOString();
      await agent.post('/api/savings/deposit').send({ amount: 3000, date: priorMonthDate });
      await agent.post('/api/savings/deposit').send({ amount: 500, date: txDate });
      await agent.post('/api/savings/withdraw').send({ amount: 1200, date: txDate });

      const dashRes = await agent.get(`/api/analytics/dashboard?month=${month}&year=${year}`);
      expect(dashRes.status).toBe(200);
      expect(dashRes.body.balances.availableBalance).toBe(-3000.25);
      expect(dashRes.body.balances.totalSavingsBalance).toBe(2300);
      expect(dashRes.body.monthlySummary.netSavings).toBe(-700);
      expect(dashRes.body.monthlySummary.remainingBudget).toBe(-2000.5);
      expect(dashRes.body.monthlySummary.isOverBudget).toBe(true);

      const expSummaryRes = await agent.get(`/api/expenses/summary?month=${month}&year=${year}`);
      expect(expSummaryRes.status).toBe(200);
      expect(expSummaryRes.body.summary.remainingBudget).toBe(-2000.5);
    });

    it('proves real savings deposits do not reduce Available Balance on dashboard', async () => {
      const user = await createUser({ timezone: 'Asia/Kolkata' });
      const { agent } = await createAuthAgent(app, user);

      const now = new Date();
      const month = now.getUTCMonth() + 1;
      const year = now.getUTCFullYear();
      const txDate = new Date(Date.UTC(year, month - 1, 15, 6, 0, 0)).toISOString();

      await agent.post('/api/income').send({ title: 'Salary', amount: 30000, category: 'Salary', date: txDate });
      await agent.post('/api/expenses').send({ title: 'Rent', amount: 8000, category: 'Bills', paymentMethod: 'UPI', date: txDate });

      const beforeDash = await agent.get(`/api/analytics/dashboard?month=${month}&year=${year}`);
      expect(beforeDash.body.balances.availableBalance).toBe(22000);

      await agent.post('/api/savings/deposit').send({ amount: 10000, date: txDate });

      const afterDash = await agent.get(`/api/analytics/dashboard?month=${month}&year=${year}`);
      expect(afterDash.body.balances.availableBalance).toBe(22000);
      expect(afterDash.body.balances.totalSavingsBalance).toBe(10000);
    });
  });

  describe('Integer Paise Arithmetic Precision', () => {
    it('prevents classic IEEE-754 float drift across deposits & withdrawals in savingsService', async () => {
      const user = await createUser();
      await savingsService.recordDeposit(user._id, { amount: 0.1 });
      await savingsService.recordDeposit(user._id, { amount: 0.2 });
      const summary = await savingsService.getSummary(user._id);
      expect(summary.totalPaise).toBe(30);
      expect(summary.balance).toBe(0.3);
      expect(toPaise(19.99) + toPaise(0.01)).toBe(2000);
      expect(fromPaise(2000)).toBe(20);
    });
  });

  describe('Timezone Month Boundaries & Anchor-Day Preservation (Asia/Kolkata)', () => {
    it('calculates exact IST boundaries including leap and non-leap February', () => {
      const jan = getMonthBoundaries(2026, 1, 'Asia/Kolkata');
      expect(jan.daysInMonth).toBe(31);
      expect(jan.startOfMonth.toISOString()).toBe('2025-12-31T18:30:00.000Z');
      expect(jan.endOfMonth.toISOString()).toBe('2026-01-31T18:29:59.999Z');

      const febLeap = getMonthBoundaries(2024, 2, 'Asia/Kolkata');
      expect(febLeap.daysInMonth).toBe(29);
      expect(febLeap.endOfMonth.toISOString()).toBe('2024-02-29T18:29:59.999Z');

      const febNonLeap = getMonthBoundaries(2025, 2, 'Asia/Kolkata');
      expect(febNonLeap.daysInMonth).toBe(28);
      expect(febNonLeap.endOfMonth.toISOString()).toBe('2025-02-28T18:29:59.999Z');
    });

    it('preserves anchor day 31 across Jan 31 -> Feb 28/29 -> Mar 31 in Asia/Kolkata', () => {
      // 2025 non-leap
      const jan31NonLeap = new Date('2025-01-31T04:00:00.000Z'); // 2025-01-31 09:30 IST
      const feb28 = calculateNextRecurringDate(jan31NonLeap, 'monthly', 31, 'Asia/Kolkata');
      expect(getZonedDateString(feb28, 'Asia/Kolkata')).toBe('2025-02-28');
      const mar31NonLeap = calculateNextRecurringDate(feb28, 'monthly', 31, 'Asia/Kolkata');
      expect(getZonedDateString(mar31NonLeap, 'Asia/Kolkata')).toBe('2025-03-31');

      // 2024 leap year
      const jan31Leap = new Date('2024-01-31T04:00:00.000Z');
      const feb29 = calculateNextRecurringDate(jan31Leap, 'monthly', 31, 'Asia/Kolkata');
      expect(getZonedDateString(feb29, 'Asia/Kolkata')).toBe('2024-02-29');
      const mar31Leap = calculateNextRecurringDate(feb29, 'monthly', 31, 'Asia/Kolkata');
      expect(getZonedDateString(mar31Leap, 'Asia/Kolkata')).toBe('2024-03-31');
    });
  });

  describe('Money Validation & CSV Formula Sanitization', () => {
    it('validates amounts and sanitizes CSV formula triggers', () => {
      expect(validateAmount(100).valid).toBe(true);
      expect(validateAmount('250.75').paise).toBe(25075);
      expect(validateAmount(-10).valid).toBe(false);
      expect(validateAmount(NaN).valid).toBe(false);
      expect(validateAmount(Infinity).valid).toBe(false);
      expect(validateAmount('12.345').valid).toBe(false);
      expect(sanitizeCsvCell('=1+1')).toBe('"\'=1+1"');
      expect(sanitizeCsvCell('+cmd|')).toBe('"\'+cmd|"');
      expect(sanitizeCsvCell('-2+3')).toBe('"\'-2+3"');
      expect(sanitizeCsvCell('@SUM(A1)')).toBe('"\'@SUM(A1)"');
    });
  });
});
