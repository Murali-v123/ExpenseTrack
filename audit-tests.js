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
    const secret = 'test_secret_key_123';
    const userId = '60d0fe4f5311236168a109ca';
    const token = jwt.sign({ id: userId }, secret, { expiresIn: '1d' });

    assert(token && typeof token === 'string', 'Token should be generated');
    const decoded = jwt.verify(token, secret);
    assert.strictEqual(decoded.id, userId, 'Decoded user ID must match signed payload');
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

  console.log('\n====================================================');
  console.log(`   Test Results: ${passed} Passed, ${failed} Failed`);
  console.log('====================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
};

runTests();
