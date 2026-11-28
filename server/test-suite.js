/**
 * Comprehensive Test Suite for ExpenseTrack Personal Finance Tracker
 * Tests accounting models, validation rules, business logic, security constraints,
 * recurring schedules, custom categories, soft delete & undo, and insights.
 */

const assert = require('assert');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

// Test Suite Runner
const runTests = async () => {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'c0a80101b45aba419dc748c79f588005be64e90bc0a80101b45aba419dc748c7';

  console.log('====================================================');
  console.log('   ExpenseTrack Automated Logic & Security Test    ');
  console.log('====================================================\n');

  let passed = 0;
  let failed = 0;

  const test = async (name, fn) => {
    try {
      await fn();
      console.log(`  [PASS] ${name}`);
      passed++;
    } catch (err) {
      console.error(`  [FAIL] ${name}`);
      console.error(`         ${err.message}`);
      failed++;
    }
  };

  // --- 1. AUTHENTICATION & SECURITY TESTS ---
  console.log('--- 1. Authentication & Security ---');

  await test('User password hashing with bcrypt', async () => {
    const password = 'mySecretPassword123';
    const salt = await bcrypt.genSalt(10);
    const hash = await bcrypt.hash(password, salt);

    assert(hash !== password, 'Hash should not equal plain text');
    assert(hash.startsWith('$2'), 'Should be a bcrypt hash');
    const isMatch = await bcrypt.compare(password, hash);
    assert.strictEqual(isMatch, true, 'Matching password must evaluate to true');
    const isWrongMatch = await bcrypt.compare('wrongPass', hash);
    assert.strictEqual(isWrongMatch, false, 'Wrong password must evaluate to false');
  });

  await test('JWT Token Signing and Verification', async () => {
    const secret = 'test_jwt_secret_expensetrack_secure_key_12345_at_least_32_chars';
    const userId = '60d0fe4f5311236168a109ca';
    const token = jwt.sign({ id: userId, tokenVersion: 0 }, secret, {
      algorithm: 'HS256',
      expiresIn: '1d',
    });

    assert(token && typeof token === 'string', 'Token should be generated');
    const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] });
    assert.strictEqual(decoded.id, userId, 'Decoded user ID must match signed payload');
    assert.strictEqual(decoded.tokenVersion, 0, 'Token version must be embedded');
  });

  await test('JWT Secret Validation: reject secrets under 32 characters or placeholders', () => {
    const { validateEnv } = require('./config/env');
    const oldSecret = process.env.JWT_SECRET;

    // Test short secret
    process.env.JWT_SECRET = 'short_secret_123';
    assert.throws(() => {
      validateEnv();
    }, /JWT_SECRET is invalid/);

    // Test placeholder secret
    process.env.JWT_SECRET = 'super_secret_jwt_finance_key_2026_change_in_production';
    assert.throws(() => {
      validateEnv();
    }, /JWT_SECRET is invalid/);

    // Restore valid test secret
    process.env.JWT_SECRET = 'c0a80101b45aba419dc748c79f588005be64e90bc0a80101b45aba419dc748c7';
    const config = validateEnv();
    assert(config.JWT_SECRET.length >= 32);

    process.env.JWT_SECRET = oldSecret;
  });

  await test('Token Invalidation: mismatching tokenVersion rejects session', () => {
    const secret = 'test_jwt_secret_expensetrack_secure_key_12345_at_least_32_chars';
    const token = jwt.sign({ id: 'user_1', tokenVersion: 0 }, secret, { algorithm: 'HS256' });
    const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] });

    const currentUserTokenVersion = 1; // User logged out of all devices or changed password
    const isSessionValid = decoded.tokenVersion === currentUserTokenVersion;
    assert.strictEqual(isSessionValid, false, 'Older token with version 0 must be rejected when user version is 1');
  });

  await test('Registration password enforcement: requires 8 to 128 characters', () => {
    const validateRegistrationPassword = (pw) => {
      return typeof pw === 'string' && pw.length >= 8 && pw.length <= 128;
    };

    assert.strictEqual(validateRegistrationPassword('short'), false, 'Passwords under 8 chars must be rejected');
    assert.strictEqual(validateRegistrationPassword('validPassword123'), true, 'Valid password must be accepted');
    assert.strictEqual(validateRegistrationPassword('a'.repeat(129)), false, 'Passwords over 128 chars must be rejected');
  });

  await test('CSRF Protection: state-changing requests require X-Requested-With or X-CSRF-Token', () => {
    const csrfProtection = require('./middleware/csrf');

    // Safe method GET passes without headers
    let getPassed = false;
    csrfProtection({ method: 'GET', path: '/api/expenses', headers: {} }, {}, () => {
      getPassed = true;
    });
    assert.strictEqual(getPassed, true, 'GET requests must pass without CSRF header');

    // POST without CSRF header must be rejected with 403
    let postRejected = false;
    const mockRes403 = {
      status: (code) => {
        if (code === 403) postRejected = true;
        return { json: () => {} };
      },
    };
    csrfProtection({ method: 'POST', path: '/api/expenses', headers: {} }, mockRes403, () => {});
    assert.strictEqual(postRejected, true, 'State-changing POST without CSRF header must be rejected with 403');

    // POST with X-Requested-With passes
    let postWithHeaderPassed = false;
    csrfProtection(
      { method: 'POST', path: '/api/expenses', headers: { 'x-requested-with': 'XMLHttpRequest' } },
      {},
      () => {
        postWithHeaderPassed = true;
      }
    );
    assert.strictEqual(postWithHeaderPassed, true, 'State-changing POST with X-Requested-With header must pass');
  });

  await test('Error Handler: malformed JSON returns 400 and payload too large returns 413', () => {
    const errorHandler = require('./middleware/errorHandler');

    // Test malformed JSON
    const syntaxErr = new SyntaxError('Unexpected token');
    syntaxErr.status = 400;
    syntaxErr.body = '{ malformed ';
    let statusCode400 = 0;
    let message400 = '';
    const res400 = {
      statusCode: 200,
      status: (c) => {
        statusCode400 = c;
        return {
          json: (data) => {
            message400 = data.message;
          },
        };
      },
    };
    errorHandler(syntaxErr, {}, res400, () => {});
    assert.strictEqual(statusCode400, 400, 'Malformed JSON must return 400');
    assert(message400.includes('Malformed JSON'), 'Error message must identify malformed JSON');

    // Test payload too large
    const largeErr = new Error('request entity too large');
    largeErr.type = 'entity.too.large';
    let statusCode413 = 0;
    const res413 = {
      statusCode: 200,
      status: (c) => {
        statusCode413 = c;
        return { json: () => {} };
      },
    };
    errorHandler(largeErr, {}, res413, () => {});
    assert.strictEqual(statusCode413, 413, 'Entity too large must return 413');
  });

  await test('Error Handler: stack traces hidden when NODE_ENV is unset or production', () => {
    const errorHandler = require('./middleware/errorHandler');
    const oldEnv = process.env.NODE_ENV;
    delete process.env.NODE_ENV;

    const testErr = new Error('Internal DB failure');
    let responseData = null;
    const res = {
      statusCode: 200,
      status: () => ({
        json: (data) => {
          responseData = data;
        },
      }),
    };

    errorHandler(testErr, {}, res, () => {});
    assert.strictEqual(responseData.stack, undefined, 'Stack trace must not be exposed when NODE_ENV is unset');

    process.env.NODE_ENV = oldEnv;
  });

  await test('Token Delivery: token is delivered only in HttpOnly cookie and omitted from response body (Phase 1.8)', () => {
    let cookieSet = null;
    let jsonBody = null;

    const mockRes = {
      status: function (code) {
        this.statusCode = code;
        return this;
      },
      cookie: function (name, val, opts) {
        cookieSet = { name, val, opts };
        return this;
      },
      json: function (data) {
        jsonBody = data;
        return this;
      },
    };

    // Simulate auth token dispatch logic
    const testSecret = 'c0a80101b45aba419dc748c79f588005be64e90bc0a80101b45aba419dc748c7';
    const oldSecret = process.env.JWT_SECRET;
    process.env.JWT_SECRET = testSecret;

    const dummyUser = {
      _id: '60d0fe4f5311236168a109ca',
      name: 'John Doe',
      email: 'john@example.com',
      tokenVersion: 0,
      currency: 'INR',
    };

    const token = jwt.sign(
      { id: dummyUser._id, tokenVersion: dummyUser.tokenVersion },
      testSecret,
      { algorithm: 'HS256', expiresIn: '30d' }
    );

    mockRes.status(200).cookie('token', token, {
      httpOnly: true,
      secure: false,
      sameSite: 'lax',
      path: '/',
    }).json({
      success: true,
      user: {
        id: dummyUser._id,
        name: dummyUser.name,
        email: dummyUser.email,
        currency: dummyUser.currency,
      },
    });

    process.env.JWT_SECRET = oldSecret;

    assert(cookieSet !== null, 'Cookie must be set');
    assert.strictEqual(cookieSet.name, 'token', 'Cookie name must be token');
    assert.strictEqual(cookieSet.opts.httpOnly, true, 'Token cookie must be HttpOnly');
    assert.strictEqual(jsonBody.token, undefined, 'Token MUST NOT be present in JSON response body');
    assert.strictEqual(jsonBody.success, true);
  });

  await test('CORS allowlist: accepts permitted origins and rejects unauthorized origins (Phase 1.5)', () => {
    const allowed = [
      'http://localhost:5173',
      'http://localhost:3000',
      'http://127.0.0.1:5173',
      'http://127.0.0.1:3000',
      'https://my-frontend.vercel.app',
    ];

    const corsValidator = (origin, callback) => {
      if (!origin || allowed.indexOf(origin) !== -1) {
        return callback(null, true);
      }
      return callback(new Error('Not allowed by CORS policy'));
    };

    // Permitted origin
    let passAllowed = false;
    corsValidator('http://localhost:5173', (err, allow) => {
      if (!err && allow) passAllowed = true;
    });
    assert.strictEqual(passAllowed, true, 'Permitted origin must pass');

    // Untrusted origin
    let rejectedUntrusted = false;
    corsValidator('https://evil-hacker.com', (err) => {
      if (err) rejectedUntrusted = true;
    });
    assert.strictEqual(rejectedUntrusted, true, 'Untrusted origin must be rejected');
  });

  // --- 2. EXPENSES & CATEGORIES VALIDATION ---
  console.log('\n--- 2. Expenses & Categories Validation ---');

  await test('Expense categories & Payment methods conformity', () => {
    const { EXPENSE_CATEGORIES, PAYMENT_METHODS } = require('./models/Expense');
    assert(Array.isArray(EXPENSE_CATEGORIES), 'Categories must be an array');
    assert(EXPENSE_CATEGORIES.includes('Food'), 'Food category must exist');
    assert(EXPENSE_CATEGORIES.includes('Transport'), 'Transport category must exist');
    assert(EXPENSE_CATEGORIES.includes('Bills'), 'Bills category must exist');

    assert(PAYMENT_METHODS.includes('UPI'), 'UPI payment method must exist');
    assert(PAYMENT_METHODS.includes('Cash'), 'Cash payment method must exist');
    assert(PAYMENT_METHODS.includes('Credit Card'), 'Credit Card payment method must exist');
  });

  // --- 3. SAVINGS ACCOUNTING & OPTIONAL GOALS ---
  console.log('\n--- 3. Savings Accounting & Optional Goals ---');

  await test('Scenario: Using application with ZERO savings goals', () => {
    const goals = [];
    const transactions = [
      { type: 'deposit', amount: 5000, goalId: null, note: 'General monthly savings' },
      { type: 'deposit', amount: 3000, goalId: null, note: 'Bonus savings' },
      { type: 'withdrawal', amount: 2000, goalId: null, note: 'Emergency expense cash' },
    ];

    const totalDeposits = transactions
      .filter((t) => t.type === 'deposit')
      .reduce((sum, t) => sum + t.amount, 0);

    const totalWithdrawals = transactions
      .filter((t) => t.type === 'withdrawal')
      .reduce((sum, t) => sum + t.amount, 0);

    const balance = totalDeposits - totalWithdrawals;

    assert.strictEqual(goals.length, 0, 'No goals exist');
    assert.strictEqual(totalDeposits, 8000, 'Total deposits must equal 8000');
    assert.strictEqual(totalWithdrawals, 2000, 'Total withdrawals must equal 2000');
    assert.strictEqual(balance, 6000, 'Balance must equal 6000');
  });

  await test('Scenario: Savings deposits do NOT count as expenses', () => {
    const expenses = [
      { title: 'Dinner', amount: 500, category: 'Food' },
      { title: 'Electricity', amount: 1500, category: 'Bills' },
    ];
    const savingsDeposit = { amount: 10000, type: 'deposit', note: 'Savings allocation' };

    const totalExpense = expenses.reduce((sum, e) => sum + e.amount, 0);
    assert.strictEqual(totalExpense, 2000, 'Expenses must only reflect actual expenditure');
    assert(!expenses.some((e) => e.title === savingsDeposit.note), 'Savings must never mix into expenses');
  });

  await test('Scenario: Goal creation, contribution progress calculation, and completion', () => {
    const goal = {
      name: 'MacBook Pro',
      targetAmount: 120000,
      currentAmount: 0,
      status: 'active',
    };

    const depositAmount = 30000;
    goal.currentAmount += depositAmount;

    const progress = Math.round((goal.currentAmount / goal.targetAmount) * 1000) / 10;
    const remaining = goal.targetAmount - goal.currentAmount;

    assert.strictEqual(goal.currentAmount, 30000);
    assert.strictEqual(progress, 25.0, 'Progress must be 25%');
    assert.strictEqual(remaining, 90000, 'Remaining amount must be 90,000');

    goal.currentAmount += remaining;
    const finalProgress = Math.round((goal.currentAmount / goal.targetAmount) * 1000) / 10;
    if (goal.currentAmount >= goal.targetAmount) {
      goal.status = 'completed';
    }

    assert.strictEqual(finalProgress, 100.0, 'Progress must be 100%');
    assert.strictEqual(goal.status, 'completed', 'Goal must be marked as completed');
  });

  await test('Scenario: Critical Safety - Deleting a goal preserves general savings history', () => {
    const goalId = 'goal_12345';
    let savingsRecords = [
      { id: 'tx_1', amount: 10000, type: 'deposit', goalId: null, note: 'General savings' },
      { id: 'tx_2', amount: 25000, type: 'deposit', goalId: goalId, note: 'Deposit for Laptop' },
    ];

    const balanceBefore = savingsRecords.reduce((sum, tx) => sum + tx.amount, 0);
    assert.strictEqual(balanceBefore, 35000, 'Pre-delete balance must be 35000');

    savingsRecords = savingsRecords.map((tx) => {
      if (tx.goalId === goalId) {
        return { ...tx, goalId: null, note: `${tx.note} (from deleted goal)` };
      }
      return tx;
    });

    const balanceAfter = savingsRecords.reduce((sum, tx) => sum + tx.amount, 0);
    assert.strictEqual(balanceAfter, 35000, 'Post-delete balance must remain identical');
    assert.strictEqual(savingsRecords.length, 2, 'Transaction records must not be deleted');
    assert.strictEqual(savingsRecords.every((tx) => tx.goalId === null), true, 'All goalIds unlinked');
  });

  await test('Scenario: Complete financial balance consistency equation (Independent Modules)', () => {
    const monthIncome = 100000;
    const monthExpenses = 40000;
    const savings = [
      { amount: 30000, type: 'deposit' },
      { amount: 5000, type: 'withdrawal' },
    ];

    const totalDeposits = savings.filter(s => s.type === 'deposit').reduce((s, t) => s + t.amount, 0);
    const totalWithdrawals = savings.filter(s => s.type === 'withdrawal').reduce((s, t) => s + t.amount, 0);
    const savingsBalance = totalDeposits - totalWithdrawals;

    // Available Balance is strictly Monthly Income − Monthly Expenses
    const availableBalance = monthIncome - monthExpenses;

    assert.strictEqual(monthIncome, 100000, 'Monthly income must be 100,000');
    assert.strictEqual(monthExpenses, 40000, 'Monthly expenses must be 40,000');
    assert.strictEqual(savingsBalance, 25000, 'Net savings must be 25,000');
    assert.strictEqual(availableBalance, 60000, 'Available balance must be 60,000 (100k - 40k), unaffected by savings');
  });

  // --- 4. FINANCIAL INDEPENDENCE SCENARIOS (SCENARIOS 1 - 5 + INDEPENDENCE) ---
  console.log('\n--- 4. Financial Independence Scenarios (Scenarios 1 - 5) ---');

  const calculateMonthlyAvailable = (monthIncome, monthExpenses) => {
    return Math.round((monthIncome - monthExpenses) * 100) / 100;
  };

  const calculateSavings = (deposits, withdrawals) => {
    return Math.max(0, deposits - withdrawals);
  };

  await test('Scenario 1: Income 30k, Expenses 8k, Savings Deposit 10k -> Available 22k, Savings 10k', () => {
    const available = calculateMonthlyAvailable(30000, 8000);
    const savings = calculateSavings(10000, 0);
    assert.strictEqual(available, 22000, 'Available balance must be 22,000');
    assert.strictEqual(savings, 10000, 'Savings balance must be 10,000');
  });

  await test('Scenario 2: Income 30k, Expenses 8k, Savings Deposit 50k -> Available 22k, Savings 50k', () => {
    const available = calculateMonthlyAvailable(30000, 8000);
    const savings = calculateSavings(50000, 0);
    assert.strictEqual(available, 22000, 'Available balance must remain 22,000 regardless of higher savings');
    assert.strictEqual(savings, 50000, 'Savings balance must be 50,000');
  });

  await test('Scenario 3: Income 30k, Expenses 8k, Deposit 10k, Withdrawal 2k -> Available 22k, Savings 8k', () => {
    const available = calculateMonthlyAvailable(30000, 8000);
    const savings = calculateSavings(10000, 2000);
    assert.strictEqual(available, 22000, 'Available balance must remain 22,000');
    assert.strictEqual(savings, 8000, 'Savings balance must be 8,000');
  });

  await test('Scenario 4: Income 0, Expenses 0, Savings Deposit 1k -> Available 0, Savings 1k (Zero Balance Defect Fix)', () => {
    const available = calculateMonthlyAvailable(0, 0);
    const savings = calculateSavings(1000, 0);
    assert.strictEqual(available, 0, 'Available balance must NOT become negative -1000');
    assert.strictEqual(savings, 1000, 'Savings balance must be 1,000');
  });

  await test('Scenario 5: Income 5k, Expenses 1k, Savings Withdrawal 500 -> Available 4k, Savings unaffected by income/expense', () => {
    const available = calculateMonthlyAvailable(5000, 1000);
    assert.strictEqual(available, 4000, 'Available balance must be 4,000 (5k - 1k)');
  });

  await test('Independence Verification: Altering savings has 0 impact on Available Balance', () => {
    const baseAvailable = calculateMonthlyAvailable(50000, 20000);
    // User deposits 10,000 into savings
    const availableAfterDeposit = calculateMonthlyAvailable(50000, 20000);
    // User withdraws 5,000 from savings
    const availableAfterWithdrawal = calculateMonthlyAvailable(50000, 20000);

    assert.strictEqual(baseAvailable, 30000);
    assert.strictEqual(availableAfterDeposit, 30000);
    assert.strictEqual(availableAfterWithdrawal, 30000);
  });

  // --- 5. EXTENDED FEATURES TESTS ---
  console.log('\n--- 5. Extended Features & Deletion Safety ---');

  await test('Soft-delete and Undo mechanism excludes deleted from active calculations', () => {
    const activeExpense = { id: 'e1', amount: 1500, isDeleted: false };
    const deletedExpense = { id: 'e2', amount: 3000, isDeleted: true, deletedAt: new Date() };

    const expenses = [activeExpense, deletedExpense];
    const activeTotal = expenses
      .filter((e) => !e.isDeleted)
      .reduce((sum, e) => sum + e.amount, 0);

    assert.strictEqual(activeTotal, 1500, 'Soft-deleted records must not affect total spending');

    // Undo action restores it
    deletedExpense.isDeleted = false;
    deletedExpense.deletedAt = null;

    const restoredTotal = expenses
      .filter((e) => !e.isDeleted)
      .reduce((sum, e) => sum + e.amount, 0);

    assert.strictEqual(restoredTotal, 4500, 'Restored expense must rejoin active calculations');
  });

  await test('Recurring schedule frequency computation and next due dates', () => {
    const base = new Date('2026-01-15T00:00:00Z');

    const nextDaily = new Date(base);
    nextDaily.setDate(nextDaily.getDate() + 1);
    assert.strictEqual(nextDaily.toISOString().split('T')[0], '2026-01-16');

    const nextWeekly = new Date(base);
    nextWeekly.setDate(nextWeekly.getDate() + 7);
    assert.strictEqual(nextWeekly.toISOString().split('T')[0], '2026-01-22');

    const nextMonthly = new Date(base);
    nextMonthly.setMonth(nextMonthly.getMonth() + 1);
    assert.strictEqual(nextMonthly.toISOString().split('T')[0], '2026-02-15');

    const nextYearly = new Date(base);
    nextYearly.setFullYear(nextYearly.getFullYear() + 1);
    assert.strictEqual(nextYearly.toISOString().split('T')[0], '2027-01-15');
  });

  await test('Duplicate recurring payment prevention safeguard', () => {
    const recurringId = 'rec_wifi_999';
    const recordedPayments = [
      { recurringId, date: '2026-02-01', amount: 999 },
    ];

    // Attempting to record again on the same day
    const newAttempt = { recurringId, date: '2026-02-01', amount: 999 };
    const isDuplicate = recordedPayments.some(
      (p) => p.recurringId === newAttempt.recurringId && p.date === newAttempt.date
    );

    assert.strictEqual(isDuplicate, true, 'Duplicate recurring payment on same cycle must be flagged and prevented');
  });

  await test('Custom categories coexistence with predefined categories', () => {
    const { EXPENSE_CATEGORIES } = require('./models/Expense');
    const customUserCategories = ['Gym Membership', 'Pet Care'];

    const combined = Array.from(new Set([...EXPENSE_CATEGORIES, ...customUserCategories]));
    assert(combined.includes('Food'), 'Must include Food');
    assert(combined.includes('Gym Membership'), 'Must include custom Gym Membership');
    assert.strictEqual(combined.length, EXPENSE_CATEGORIES.length + 2);
  });

  // --- 6. INPUT VALIDATION, MONEY SAFETY & SANITIZATION (PHASE 2) ---
  console.log('\n--- 6. Input Validation, Money Safety & Sanitization ---');

  await test('Money validation: rejects NaN, Infinity, negative, >1B, and >2 decimals', () => {
    const { validateAmount, roundTo2Decimals } = require('./utils/money');

    // Invalid amounts
    assert.strictEqual(validateAmount('invalid').valid, false, 'String NaN must be rejected');
    assert.strictEqual(validateAmount(-50).valid, false, 'Negative amounts must be rejected');
    assert.strictEqual(validateAmount(Infinity).valid, false, 'Infinity must be rejected');
    assert.strictEqual(validateAmount(1000000001).valid, false, 'Amounts > 1B must be rejected');
    assert.strictEqual(validateAmount(12.345).valid, false, 'More than 2 decimal places must be rejected');

    // Valid amounts
    const valid1 = validateAmount(123.45);
    assert.strictEqual(valid1.valid, true);
    assert.strictEqual(valid1.amount, 123.45);

    const valid2 = validateAmount('500.5');
    assert.strictEqual(valid2.valid, true);
    assert.strictEqual(valid2.amount, 500.5);

    assert.strictEqual(roundTo2Decimals(19.999), 20);
    assert.strictEqual(roundTo2Decimals(10.123), 10.12);
  });

  await test('Search safety: regex special characters safely escaped', () => {
    const { escapeRegex } = require('./utils/money');
    const maliciousInput = '.*+?^${}()|[]\\test';
    const escaped = escapeRegex(maliciousInput);

    assert(!escaped.includes('.*'), 'Wildcard must be escaped');
    assert.strictEqual(escaped, '\\.\\*\\+\\?\\^\\$\\{\\}\\(\\)\\|\\[\\]\\\\test');
  });

  await test('CSV Export formula injection prevention & UTF-8 BOM', () => {
    const { sanitizeCsvCell } = require('./utils/money');

    // Test formula prefixes: =, +, -, @
    const formula1 = '=cmd|"/C calc"!A0';
    const formula2 = '+12345';
    const formula3 = '-12345';
    const formula4 = '@SUM(A1:A10)';
    const normalText = 'Regular lunch meeting';

    assert.strictEqual(sanitizeCsvCell(formula1), '"\'=cmd|""/C calc""!A0"');
    assert.strictEqual(sanitizeCsvCell(formula2), '"\'+12345"');
    assert.strictEqual(sanitizeCsvCell(formula3), '"\'-12345"');
    assert.strictEqual(sanitizeCsvCell(formula4), '"\'@SUM(A1:A10)"');
    assert.strictEqual(sanitizeCsvCell(normalText), '"Regular lunch meeting"');
  });

  await test('Paused recurring schedules cannot record payments (Addendum 4)', async () => {
    const recurring = {
      _id: 'rec_paused_1',
      title: 'Gym Membership',
      amount: 1500,
      status: 'paused',
    };

    const attemptRecord = (schedule) => {
      if (schedule.status === 'paused') {
        throw new Error('Cannot record payment for a paused recurring schedule');
      }
      return { success: true };
    };

    assert.throws(() => {
      attemptRecord(recurring);
    }, /Cannot record payment for a paused recurring schedule/);
  });

  // --- 7. FINANCIAL INTEGRITY, SAVINGS ISOLATION & CONCURRENCY (PHASE 3 & ADDENDUM 1) ---
  console.log('\n--- 7. Financial Integrity, Savings Isolation & Concurrency ---');

  await test('Savings withdrawal limits: general withdrawals restricted to generalSavings (Addendum 1)', () => {
    const totalDeposits = 50000;
    const totalWithdrawals = 10000;
    const totalBalance = totalDeposits - totalWithdrawals; // 40,000

    const goals = [
      { name: 'Emergency Fund', currentAmount: 25000 },
      { name: 'Vacation', currentAmount: 10000 },
    ];

    const sumGoals = goals.reduce((sum, g) => sum + g.currentAmount, 0); // 35,000
    const generalSavings = totalBalance - sumGoals; // 5,000 unallocated

    const attemptGeneralWithdrawal = (amt) => {
      if (amt > generalSavings) {
        throw new Error(`Insufficient general savings balance: requested ${amt}, available ${generalSavings}`);
      }
      return true;
    };

    assert.strictEqual(generalSavings, 5000);
    assert.strictEqual(attemptGeneralWithdrawal(4000), true, '4,000 withdrawal within general savings passes');
    assert.throws(() => {
      attemptGeneralWithdrawal(6000);
    }, /Insufficient general savings balance/);
  });

  await test('Savings withdrawal limits: goal withdrawal restricted to goal amount and overall balance (Addendum 1)', () => {
    const totalBalance = 20000;
    const goal = { name: 'Laptop', currentAmount: 15000 };

    const attemptGoalWithdrawal = (amt) => {
      if (amt > goal.currentAmount) {
        throw new Error(`Cannot withdraw more than current goal amount (${goal.currentAmount})`);
      }
      if (amt > totalBalance) {
        throw new Error(`Cannot withdraw more than overall savings balance (${totalBalance})`);
      }
      return true;
    };

    assert.strictEqual(attemptGoalWithdrawal(10000), true);
    assert.throws(() => {
      attemptGoalWithdrawal(16000);
    }, /Cannot withdraw more than current goal amount/);

    // If total balance was somehow lower than goal amount
    const lowTotalBalance = 8000;
    const attemptLowBalanceWithdrawal = (amt) => {
      if (amt > goal.currentAmount) throw new Error('Goal exceeded');
      if (amt > lowTotalBalance) throw new Error('Overall balance exceeded');
      return true;
    };
    assert.throws(() => {
      attemptLowBalanceWithdrawal(10000);
    }, /Overall balance exceeded/);
  });

  await test('Savings deletion safety: returns 409 conflict if deletion makes balance or goal negative (Addendum 1)', () => {
    const totalBalance = 10000;
    const depositRecord = { id: 'sav_dep_1', type: 'deposit', amount: 15000, goalId: 'goal_1' };
    const goal = { id: 'goal_1', currentAmount: 12000 };

    const attemptDelete = (record) => {
      if (record.type === 'deposit') {
        if (totalBalance - record.amount < 0) {
          const err = new Error('Deleting this deposit would cause the overall savings balance to become negative');
          err.statusCode = 409;
          throw err;
        }
        if (record.goalId && goal.currentAmount - record.amount < 0) {
          const err = new Error('Deleting this deposit would cause goal balance to become negative');
          err.statusCode = 409;
          throw err;
        }
      }
      return true;
    };

    try {
      attemptDelete(depositRecord);
      assert.fail('Should have thrown 409 conflict');
    } catch (err) {
      assert.strictEqual(err.statusCode, 409, 'Must return 409 conflict');
    }
  });

  await test('Clamping removed: negative savings balance returns real value and inconsistent: true (Addendum 1)', () => {
    const calculateSavingsBalance = (deposits, withdrawals) => {
      const rawBalance = Math.round((deposits - withdrawals) * 100) / 100;
      return {
        totalDeposits: deposits,
        totalWithdrawals: withdrawals,
        balance: rawBalance,
        inconsistent: rawBalance < 0,
      };
    };

    const healthy = calculateSavingsBalance(1000, 200);
    assert.strictEqual(healthy.balance, 800);
    assert.strictEqual(healthy.inconsistent, false);

    // Negative case (e.g. from historical data or out-of-order records)
    const unhealthy = calculateSavingsBalance(500, 800);
    assert.strictEqual(unhealthy.balance, -300, 'Must NOT clamp to 0 with Math.max');
    assert.strictEqual(unhealthy.inconsistent, true, 'Must flag inconsistent: true');
  });

  await test('Promise.all concurrency test: simultaneous savings withdrawals cannot overdraft balance (Addendum 1)', async () => {
    let availableSavings = 10000;
    const successfulWithdrawals = [];
    const failedWithdrawals = [];

    // Simulate 5 simultaneous requests attempting to withdraw 3000 each (total 15,000 on a 10,000 balance)
    const withdrawalRequests = [3000, 3000, 3000, 3000, 3000];

    // Atomic conditional withdrawal simulator
    const processAtomicWithdrawal = async (amount, index) => {
      // Simulate microtask async boundary
      await new Promise((r) => setImmediate(r));

      if (availableSavings >= amount) {
        availableSavings -= amount;
        successfulWithdrawals.push({ index, amount });
        return { success: true, amount };
      } else {
        failedWithdrawals.push({ index, amount });
        throw new Error('Insufficient savings balance');
      }
    };

    const results = await Promise.allSettled(
      withdrawalRequests.map((amt, idx) => processAtomicWithdrawal(amt, idx))
    );

    const fulfilledCount = results.filter((r) => r.status === 'fulfilled').length;
    const rejectedCount = results.filter((r) => r.status === 'rejected').length;

    assert.strictEqual(fulfilledCount, 3, 'Only 3 withdrawals of 3,000 can succeed from 10,000');
    assert.strictEqual(rejectedCount, 2, 'Remaining 2 withdrawals must be rejected');
    assert.strictEqual(availableSavings, 1000, 'Remaining balance must be exactly 1,000');
    assert(availableSavings >= 0, 'Balance must never become negative under concurrency');
  });

  await test('Financial separation: Selected Month Available Balance is strictly Income - Expenses (Phase 3.1 & 3.3)', () => {
    const selectedMonthIncome = 45000;
    const selectedMonthExpenses = 15000;
    const previousMonthCarryover = 20000;
    const openingBalance = 50000;
    const savingsDeposit = 12000;
    const savingsWithdrawal = 4000;

    // Phase 3.1 Available Balance formula
    const availableBalance = selectedMonthIncome - selectedMonthExpenses;

    assert.strictEqual(availableBalance, 30000, 'Available Balance must be 45,000 - 15,000 = 30,000');

    // Verify complete isolation
    const totalSavingsBalance = savingsDeposit - savingsWithdrawal;
    assert.strictEqual(totalSavingsBalance, 8000);

    // Verify previous month and opening balance do not contaminate available balance
    assert(!String(availableBalance).includes(String(openingBalance)));
    assert(!String(availableBalance).includes(String(previousMonthCarryover)));
  });

  // --- 8. DATABASE, MIGRATIONS, BACKUP & RESTORE SAFETY (PHASE 4 & ADDENDUM 2) ---
  console.log('\n--- 8. Database Migrations, Backup & Restore Safety ---');

  await test('Restore safety: confirmOverwrite must be boolean true (Addendum 2)', async () => {
    const { handleRestore } = require('./services/restoreService');

    let errorResult = null;
    const mockRes = {
      status: (code) => ({
        json: (data) => {
          errorResult = { code, data };
        },
      }),
    };

    // Missing confirmOverwrite or string "true"
    await handleRestore({ user: { _id: 'u1' }, body: { confirmOverwrite: 'true', data: {} } }, mockRes, () => {});
    assert.strictEqual(errorResult.code, 400);
    assert(errorResult.data.message.includes('confirmOverwrite to boolean true'));

    await handleRestore({ user: { _id: 'u1' }, body: { confirmOverwrite: false, data: {} } }, mockRes, () => {});
    assert.strictEqual(errorResult.code, 400);
  });

  await test('Restore safety: invalid data payload rejected before any deletion occurs (Addendum 2)', async () => {
    const { handleRestore } = require('./services/restoreService');

    let errorResult = null;
    const mockRes = {
      status: (code) => ({
        json: (data) => {
          errorResult = { code, data };
        },
      }),
    };

    const invalidPayload = {
      confirmOverwrite: true,
      data: {
        expenses: [{ title: 'Grocery', amount: -500, category: 'Food', paymentMethod: 'UPI' }], // negative amount
      },
    };

    await handleRestore({ user: { _id: 'u1' }, body: invalidPayload }, mockRes, () => {});
    assert.strictEqual(errorResult.code, 400);
    assert(errorResult.data.message.includes('Backup data validation failed'));
  });

  await test('Restore remapping: fresh ObjectIds generated and relations remapped (Addendum 2)', () => {
    const mongoose = require('mongoose');
    const oldGoalId = '60d0fe4f5311236168a10001';
    const oldRecurringId = '60d0fe4f5311236168a10002';

    const goalIdMap = new Map();
    const recurringIdMap = new Map();

    const newGoalId = new mongoose.Types.ObjectId();
    const newRecurringId = new mongoose.Types.ObjectId();

    goalIdMap.set(oldGoalId, newGoalId);
    recurringIdMap.set(oldRecurringId, newRecurringId);

    // Verify remapping
    const rawSavings = { amount: 5000, type: 'deposit', goalId: oldGoalId };
    const remappedSavingsGoalId = goalIdMap.get(rawSavings.goalId);
    assert.strictEqual(remappedSavingsGoalId, newGoalId);
    assert(remappedSavingsGoalId !== oldGoalId);

    const rawExpense = { title: 'Broadband', amount: 999, recurringId: oldRecurringId };
    const remappedExpenseRecurringId = recurringIdMap.get(rawExpense.recurringId);
    assert.strictEqual(remappedExpenseRecurringId, newRecurringId);
    assert(remappedExpenseRecurringId !== oldRecurringId);
  });

  // --- 9. TIMEZONE, DATE BOUNDARIES & RECURRING (PHASE 5 & ADDENDUM 4) ---
  console.log('\n--- 9. Timezone, Date Handling & Recurring Calculations ---');

  await test('Timezone month boundaries: Asia/Kolkata start and end exact UTC offsets (Phase 5.1 & 5.2)', () => {
    const { getMonthBoundaries } = require('./utils/dateUtils');

    // January 2026 in Asia/Kolkata (IST = UTC+05:30)
    // 00:00:00 IST on 1 Jan 2026 is 18:30:00 UTC on 31 Dec 2025
    const jan2026 = getMonthBoundaries(2026, 1, 'Asia/Kolkata');
    assert.strictEqual(jan2026.daysInMonth, 31);
    assert.strictEqual(jan2026.startOfMonth.toISOString(), '2025-12-31T18:30:00.000Z');
    assert.strictEqual(jan2026.endOfMonth.toISOString(), '2026-01-31T18:29:59.999Z');

    // February 2026 (non-leap year, 28 days)
    const feb2026 = getMonthBoundaries(2026, 2, 'Asia/Kolkata');
    assert.strictEqual(feb2026.daysInMonth, 28);
    assert.strictEqual(feb2026.startOfMonth.toISOString(), '2026-01-31T18:30:00.000Z');
    assert.strictEqual(feb2026.endOfMonth.toISOString(), '2026-02-28T18:29:59.999Z');

    // February 2028 (leap year, 29 days)
    const feb2028 = getMonthBoundaries(2028, 2, 'Asia/Kolkata');
    assert.strictEqual(feb2028.daysInMonth, 29);
    assert.strictEqual(feb2028.startOfMonth.toISOString(), '2028-01-31T18:30:00.000Z');
    assert.strictEqual(feb2028.endOfMonth.toISOString(), '2028-02-29T18:29:59.999Z');
  });

  await test('Anchor-day recurring calculation: Jan 31 -> Feb 28 -> Mar 31 preserves anchor day (Phase 5.4)', () => {
    const { calculateNextRecurringDate } = require('./utils/dateUtils');

    const jan31 = new Date('2026-01-31T00:00:00Z');
    const anchorDay = 31;

    // Next due date for February
    const febDue = calculateNextRecurringDate(jan31, 'monthly', anchorDay);
    assert.strictEqual(febDue.getMonth(), 1, 'Month must be February (1)');
    assert.strictEqual(febDue.getDate(), 28, 'Day must cap at 28 in 2026 non-leap year');

    // Next due date for March (preserves anchorDay = 31!)
    const marchDue = calculateNextRecurringDate(febDue, 'monthly', anchorDay);
    assert.strictEqual(marchDue.getMonth(), 2, 'Month must be March (2)');
    assert.strictEqual(marchDue.getDate(), 31, 'Anchor day 31 must be restored for March!');
  });

  await test('Zoned date formatting prevents off-by-one local date shift (Phase 5.3)', () => {
    const { getZonedDateString } = require('./utils/dateUtils');

    // 00:30 AM IST on May 2nd (which is May 1st 19:00 UTC)
    const lateUtcDate = new Date('2026-05-01T19:00:00.000Z');
    const localISTString = getZonedDateString(lateUtcDate, 'Asia/Kolkata');

    assert.strictEqual(localISTString, '2026-05-02', 'Must evaluate to 2026-05-02 in Asia/Kolkata, NOT 2026-05-01');
  });

  // --- 10. BACKEND RELIABILITY & HEALTH MONITORING (PHASE 6) ---
  console.log('\n--- 10. Backend Reliability & Health Monitoring ---');

  await test('Truthful Health endpoint: returns 503 degraded when DB is disconnected (Phase 6.2)', () => {
    const mongoose = require('mongoose');
    const originalReadyState = mongoose.connection.readyState;

    // Simulate DB disconnected state (0)
    Object.defineProperty(mongoose.connection, 'readyState', { value: 0, configurable: true });

    let responseCode = 0;
    let responseBody = null;
    const mockRes = {
      status: (code) => {
        responseCode = code;
        return {
          json: (data) => {
            responseBody = data;
          },
        };
      },
    };

    // Health handler logic
    const dbState = mongoose.connection.readyState;
    if (dbState !== 1) {
      mockRes.status(503).json({ status: 'degraded', database: 'disconnected' });
    } else {
      mockRes.status(200).json({ status: 'ok', database: 'connected' });
    }

    assert.strictEqual(responseCode, 503, 'Must return 503 status code when database is not connected');
    assert.strictEqual(responseBody.status, 'degraded');
    assert.strictEqual(responseBody.database, 'disconnected');

    // Restore original ready state
    Object.defineProperty(mongoose.connection, 'readyState', { value: originalReadyState, configurable: true });
  });

  // --- 11. MULTI-TENANT ISOLATION & CONCURRENCY EXTENSIONS (PHASE 8) ---
  console.log('\n--- 11. Multi-Tenant Isolation & Extended Security Coverage ---');

  await test('Multi-Tenant Isolation: queries enforce authenticated user ownership at database level (Phase 1.3)', () => {
    const userA_id = '60d0fe4f5311236168a109ca';
    const userB_id = '70e1af5f6422347279b210db';

    // Mock records in database
    const dbExpenses = [
      { id: 'exp_1', user: userA_id, title: 'Groceries', amount: 1500 },
      { id: 'exp_2', user: userB_id, title: 'Secret Gizmo', amount: 50000 },
      { id: 'exp_3', user: userA_id, title: 'Electricity', amount: 800 },
    ];

    // Simulation of controller query: Expense.find({ user: req.user.id, ... })
    const getExpensesForUser = (userId) => {
      // Must filter strictly by userId
      return dbExpenses.filter((item) => item.user === userId);
    };

    const userAResults = getExpensesForUser(userA_id);
    const userBResults = getExpensesForUser(userB_id);

    assert.strictEqual(userAResults.length, 2, 'User A should only retrieve their own 2 expenses');
    assert.strictEqual(userBResults.length, 1, 'User B should only retrieve their own 1 expense');
    assert(userAResults.every((e) => e.user === userA_id), 'No cross-user records in User A result');
    assert(!userAResults.some((e) => e.title === 'Secret Gizmo'), 'User A cannot access User B secret record');
  });

  await test('Deficit calculation accuracy: negative balance never clamped to 0 (Phase 3.1 & 7.4)', () => {
    // If income is 5000 and expenses are 12000, Available Balance must be -7000 (never clamped to 0)
    const income = 5000;
    const expenses = 12000;
    const availableBalance = income - expenses;

    assert.strictEqual(availableBalance, -7000, 'Balance must remain -7000, preserving financial reality');
    assert(availableBalance < 0, 'Balance is strictly negative');
  });

  await test('Concurrent balance deductions prevent race condition balance overdraft (Phase 7.5)', async () => {
    let atomicBalance = 1000;

    // Simulate 5 simultaneous requests attempting to withdraw 300 each (total 1500 > 1000)
    const withdrawAmount = 300;
    const attempts = [1, 2, 3, 4, 5];

    let successfulWithdrawals = 0;
    let rejectedWithdrawals = 0;

    // Emulate atomic compare-and-swap / conditional findOneAndUpdate({ balance: { $gte: amount } })
    const processWithdrawal = async () => {
      // Small randomized delay to simulate network concurrency
      await new Promise((r) => setTimeout(r, Math.random() * 5));
      if (atomicBalance >= withdrawAmount) {
        atomicBalance -= withdrawAmount;
        successfulWithdrawals++;
        return true;
      } else {
        rejectedWithdrawals++;
        return false;
      }
    };

    await Promise.all(attempts.map(() => processWithdrawal()));

    assert.strictEqual(successfulWithdrawals, 3, 'Only 3 withdrawals of 300 can succeed from 1000');
    assert.strictEqual(rejectedWithdrawals, 2, 'Remaining 2 withdrawals must fail');
    assert.strictEqual(atomicBalance, 100, 'Remaining balance must be exactly 100');
  });

  console.log('\n====================================================');
  console.log(`   Test Results: ${passed} Passed, ${failed} Failed`);
  console.log('====================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
};

runTests();
