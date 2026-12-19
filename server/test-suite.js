/**
 * Fast Real-Module Verification Runner (Phase 3.1)
 * Exercises actual application modules (env, csrf, sanitize, errorHandler,
 * money utils, dateUtils, restore validation) without simulated inline logic.
 * Full Supertest + MongoMemoryReplSet integration & concurrency tests run via Jest (`npm test`).
 */
'use strict';

const assert = require('assert');
const crypto = require('crypto');

const { validateEnv } = require('./config/env');
const {
  validateAmount,
  roundTo2Decimals,
  toPaise,
  fromPaise,
  sumPaise,
  escapeRegex,
  sanitizeCsvCell,
  isValidObjectId,
  parseValidDate,
} = require('./utils/money');
const {
  getMonthBoundaries,
  getZonedDateString,
  calculateNextRecurringDate,
} = require('./utils/dateUtils');
const csrfProtection = require('./middleware/csrf');
const { findUnsafeKey } = require('./middleware/sanitize');
const errorHandler = require('./middleware/errorHandler');
const { validateBackupPayload } = require('./services/restoreService');

async function runTests() {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'c0a80101b45aba419dc748c79f588005be64e90bc0a80101b45aba419dc748c7';

  console.log('====================================================');
  console.log('   ExpenseTrack Real-Module Verification Suite      ');
  console.log('====================================================\n');

  let passed = 0;
  let failed = 0;

  const test = async (name, fn) => {
    try {
      await fn();
      console.log(`  [PASS] ${name}`);
      passed++;
    } catch (err) {
      console.error(`  [FAIL] ${name}: ${err.message}`);
      failed++;
    }
  };

  await test('validateEnv rejects short/placeholder JWT_SECRET and accepts 64-char secret', () => {
    const old = process.env.JWT_SECRET;
    process.env.JWT_SECRET = 'short';
    assert.throws(() => validateEnv(), /JWT_SECRET is invalid/);
    process.env.JWT_SECRET = 'super_secret_placeholder_change_in_production_1234';
    assert.throws(() => validateEnv(), /JWT_SECRET is invalid/);
    process.env.JWT_SECRET = old;
    assert(validateEnv().JWT_SECRET.length >= 32);
  });

  await test('csrfProtection requires matching double-submit cookie+header or X-Requested-With', () => {
    const mockRes = () => {
      const r = { statusCode: 200, body: null };
      r.status = (c) => { r.statusCode = c; return r; };
      r.json = (b) => { r.body = b; return r; };
      return r;
    };

    // Missing cookie bypass must fail
    const res1 = mockRes();
    let next1 = false;
    csrfProtection(
      { method: 'POST', path: '/expenses', headers: { 'x-csrf-token': 'arbitrary_token_123456' }, cookies: {} },
      res1,
      () => { next1 = true; }
    );
    assert.strictEqual(next1, false);
    assert.strictEqual(res1.statusCode, 403);

    // Valid matching token + cookie passes
    const tok = crypto.randomBytes(16).toString('hex');
    const res2 = mockRes();
    let next2 = false;
    csrfProtection(
      { method: 'POST', path: '/expenses', headers: { 'x-csrf-token': tok }, cookies: { 'XSRF-TOKEN': tok } },
      res2,
      () => { next2 = true; }
    );
    assert.strictEqual(next2, true);
  });

  await test('findUnsafeKey detects NoSQL $ operators, dotted keys, and __proto__', () => {
    assert.strictEqual(findUnsafeKey({ amount: { $gt: 0 } }), 'amount.$gt');
    assert.strictEqual(findUnsafeKey({ 'user.isAdmin': true }), 'user.isAdmin');
    assert.strictEqual(findUnsafeKey(JSON.parse('{"__proto__":{"polluted":true}}')), '__proto__');
    assert.strictEqual(findUnsafeKey({ title: 'Lunch', amount: 120 }), null);
  });

  await test('errorHandler returns 400 on malformed JSON and omits stack traces outside dev', () => {
    const res = { statusCode: 200, body: null, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; } };
    const syntaxErr = new SyntaxError('Unexpected token');
    syntaxErr.status = 400;
    syntaxErr.body = '{bad';
    errorHandler(syntaxErr, {}, res, () => {});
    assert.strictEqual(res.statusCode, 400);
    assert.strictEqual(res.body.stack, undefined);
  });

  await test('money utils: integer paise arithmetic prevents IEEE-754 drift & validates amounts', () => {
    assert.strictEqual(sumPaise([0.1, 0.2]), 30);
    assert.strictEqual(fromPaise(sumPaise([0.1, 0.2])), 0.3);
    assert.strictEqual(toPaise(roundTo2Decimals(12.345)), 1235);
    assert.strictEqual(validateAmount(-1).valid, false);
    assert.strictEqual(validateAmount('12.345').valid, false);
    assert.strictEqual(validateAmount('250.75').paise, 25075);
    assert.strictEqual(isValidObjectId('507f1f77bcf86cd799439011'), true);
    assert.strictEqual(isValidObjectId('not-an-id'), false);
    assert.strictEqual(parseValidDate('invalid-date'), null);
    assert.strictEqual(escapeRegex('a+b(c)'), 'a\\+b\\(c\\)');
    assert.strictEqual(sanitizeCsvCell('=CMD()'), '"\'=CMD()"');
  });

  await test('dateUtils: exact IST boundaries and Jan 31 -> Feb 28/29 -> Mar 31 anchor-day', () => {
    const feb24 = getMonthBoundaries(2024, 2, 'Asia/Kolkata');
    assert.strictEqual(feb24.daysInMonth, 29);
    assert.strictEqual(feb24.startOfMonth.toISOString(), '2024-01-31T18:30:00.000Z');

    const jan31 = new Date('2025-01-31T04:00:00.000Z');
    const feb28 = calculateNextRecurringDate(jan31, 'monthly', 31, 'Asia/Kolkata');
    assert.strictEqual(getZonedDateString(feb28, 'Asia/Kolkata'), '2025-02-28');
    const mar31 = calculateNextRecurringDate(feb28, 'monthly', 31, 'Asia/Kolkata');
    assert.strictEqual(getZonedDateString(mar31, 'Asia/Kolkata'), '2025-03-31');
  });

  await test('validateBackupPayload rejects over-withdrawn, over-allocated, and broken-ref backups', () => {
    assert.throws(
      () => validateBackupPayload({ savings: [{ amount: 100, type: 'deposit' }, { amount: 200, type: 'withdrawal' }] }),
      /withdrawals.*exceed deposits/i
    );
    assert.throws(
      () => validateBackupPayload({ savings: [{ amount: 100, type: 'deposit' }], goals: [{ name: 'G', targetAmount: 500, currentAmount: 200 }] }),
      /allocated.*exceed net savings/i
    );
    assert.throws(
      () => validateBackupPayload({ expenses: [{ title: 'X', amount: 10, category: 'Food', paymentMethod: 'UPI', recurringId: 'missing' }] }),
      /missing recurringId/i
    );
  });

  console.log(`\n====================================================`);
  console.log(`   Test Results: ${passed} Passed, ${failed} Failed`);
  console.log(`====================================================`);

  if (failed > 0) process.exit(1);
}

runTests();
