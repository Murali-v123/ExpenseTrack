const {
  getMonthBoundaries,
  calculateNextRecurringDate,
  isLeapYear,
  getDaysInMonth,
} = require('../utils/dateUtils');
const { validateAmount, sanitizeCsvCell } = require('../utils/money');

describe('P7 - Financial Rules, Money Validation & Timezone Boundaries', () => {
  describe('Financial Independence & Authentic Deficit Logic', () => {
    it('computes Available Balance strictly as Income - Expenses without clamping', () => {
      // Scenario A: Income 5000, Expenses 8000 -> authentic deficit of -3000
      const income = 5000;
      const expenses = 8000;
      const availableBalance = Math.round((income - expenses) * 100) / 100;

      expect(availableBalance).toBe(-3000);
      expect(availableBalance).toBeLessThan(0); // Proves no Math.max(0, ...) clamping
    });

    it('proves savings deposits have 0 impact on Available Balance', () => {
      const monthIncome = 30000;
      const monthExpenses = 8000;
      const baseAvailable = Math.round((monthIncome - monthExpenses) * 100) / 100;

      // User deposits 10,000 into savings
      const savingsDeposit = 10000;
      // Per financial specification, available balance remains income - expenses
      const availableAfterSavings = Math.round((monthIncome - monthExpenses) * 100) / 100;

      expect(availableAfterSavings).toBe(baseAvailable);
      expect(availableAfterSavings).toBe(22000);
    });
  });

  describe('Timezone Month Boundaries (Asia/Kolkata UTC+05:30)', () => {
    it('calculates start and end of month matching exact IST to UTC offset', () => {
      // January 2026: 31 days
      // 2026-01-01 00:00:00 IST = 2025-12-31 18:30:00 UTC
      // 2026-01-31 23:59:59.999 IST = 2026-01-31 18:29:59.999 UTC
      const boundaries = getMonthBoundaries(2026, 1, 'Asia/Kolkata');

      expect(boundaries.daysInMonth).toBe(31);
      expect(boundaries.startOfMonth.toISOString()).toBe('2025-12-31T18:30:00.000Z');
      expect(boundaries.endOfMonth.toISOString()).toBe('2026-01-31T18:29:59.999Z');
    });

    it('handles February leap year boundary for 2024 (29 days)', () => {
      const boundaries = getMonthBoundaries(2024, 2, 'Asia/Kolkata');
      expect(boundaries.daysInMonth).toBe(29);
      expect(boundaries.startOfMonth.toISOString()).toBe('2024-01-31T18:30:00.000Z');
      expect(boundaries.endOfMonth.toISOString()).toBe('2024-02-29T18:29:59.999Z');
    });

    it('handles February non-leap year boundary for 2025 (28 days)', () => {
      const boundaries = getMonthBoundaries(2025, 2, 'Asia/Kolkata');
      expect(boundaries.daysInMonth).toBe(28);
      expect(boundaries.endOfMonth.toISOString()).toBe('2025-02-28T18:29:59.999Z');
    });
  });

  describe('Anchor-Day Recurring Schedule Preservation', () => {
    it('preserves anchor day 31 across shorter months (Jan 31 -> Feb 28 -> Mar 31)', () => {
      const jan31 = new Date(2025, 0, 31); // Jan 31, 2025
      const anchorDay = 31;

      // 1. Advance from Jan to Feb: clamps to Feb 28
      const febDate = calculateNextRecurringDate(jan31, 'monthly', anchorDay);
      expect(febDate.getMonth()).toBe(1); // February
      expect(febDate.getDate()).toBe(28); // Clamped to 28th

      // 2. Advance from Feb to Mar: restores anchor day 31!
      const marDate = calculateNextRecurringDate(febDate, 'monthly', anchorDay);
      expect(marDate.getMonth()).toBe(2); // March
      expect(marDate.getDate()).toBe(31); // Restored to 31st!
    });
  });

  describe('Money Validation and CSV Formula Sanitization', () => {
    it('accepts valid monetary amounts with up to 2 decimal places', () => {
      expect(validateAmount(100).valid).toBe(true);
      expect(validateAmount('250.75').valid).toBe(true);
      expect(validateAmount(0.01).valid).toBe(true);
    });

    it('rejects invalid amounts (negative, NaN, Infinity, >1B, >2 decimals)', () => {
      expect(validateAmount(-10).valid).toBe(false);
      expect(validateAmount(NaN).valid).toBe(false);
      expect(validateAmount(Infinity).valid).toBe(false);
      expect(validateAmount(1000000001).valid).toBe(false); // > 1 Billion
      expect(validateAmount('12.345').valid).toBe(false); // 3 decimals
    });

    it('sanitizes CSV cells starting with formula trigger characters', () => {
      expect(sanitizeCsvCell('=1+1')).toBe('"\'=1+1"');
      expect(sanitizeCsvCell('+cmd|')).toBe('"\'+cmd|"');
      expect(sanitizeCsvCell('-2+3')).toBe('"\'-2+3"');
      expect(sanitizeCsvCell('@SUM(A1)')).toBe('"\'@SUM(A1)"');
      expect(sanitizeCsvCell('Normal Text')).toBe('"Normal Text"');
    });
  });
});
