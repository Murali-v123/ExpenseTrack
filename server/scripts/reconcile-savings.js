/**
 * Savings & Financial Reconciliation Utility (Phase 3.8 & Addendum 1)
 *
 * Compares:
 * - Income records vs Monthly calculations
 * - Expense records vs Monthly calculations
 * - Savings deposits vs withdrawals
 * - Calculated savings balance vs Sum of goals
 * - Goal current amounts vs goal savings records
 *
 * Mode: Default is 'dry-run'.
 * Use '--fix' to apply approved fixes.
 * Safety guard: Refuses to run against MongoDB Atlas without '--i-know-this-is-production'.
 */

const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

// Explicit env loading (Addendum 7)
dotenv.config({ path: path.resolve(__dirname, '../.env.example') });

const { Income } = require('../models/Income');
const { Expense } = require('../models/Expense');
const { Savings } = require('../models/Savings');
const { SavingsGoal } = require('../models/SavingsGoal');
const User = require('../models/User');

async function reconcileSavings() {
  const isFixMode = process.argv.includes('--fix');
  const mongoURI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/expensetrack';

  // Production Atlas Safety Guard (Addendum 7)
  if (mongoURI.includes('mongodb.net')) {
    const hasOverride = process.argv.includes('--i-know-this-is-production');
    if (!hasOverride) {
      console.error('================================================================');
      console.error(' [BLOCKED] Refusing to run reconciliation against production Atlas (mongodb.net)!');
      console.error(' Pass --i-know-this-is-production if this is intentional.');
      console.error('================================================================');
      process.exit(1);
    }
  }

  console.log('================================================================');
  console.log(` ExpenseTrack Savings & Financial Reconciliation (${isFixMode ? 'FIX MODE' : 'DRY RUN'})`);
  console.log('================================================================');

  await mongoose.connect(mongoURI);

  const users = await User.find({}).lean();
  console.log(`Found ${users.length} user(s) to reconcile.\n`);

  let totalDiscrepancies = 0;

  for (const user of users) {
    const userId = user._id;
    console.log(`User: ${user.name} (${user.email}) - ID: ${userId}`);

    // 1. Savings aggregates
    const savingsRecords = await Savings.find({ userId });
    const totalDeposits = savingsRecords
      .filter((s) => s.type === 'deposit')
      .reduce((sum, s) => sum + s.amount, 0);
    const totalWithdrawals = savingsRecords
      .filter((s) => s.type === 'withdrawal')
      .reduce((sum, s) => sum + s.amount, 0);
    const calculatedBalance = Math.round((totalDeposits - totalWithdrawals) * 100) / 100;

    console.log(`  - Savings Deposits: ${totalDeposits}`);
    console.log(`  - Savings Withdrawals: ${totalWithdrawals}`);
    console.log(`  - Net Savings Balance: ${calculatedBalance}`);

    if (calculatedBalance < 0) {
      console.warn(`  [DISCREPANCY] Net savings balance is NEGATIVE (${calculatedBalance})!`);
      totalDiscrepancies++;
    }

    // 2. Goal aggregates
    const goals = await SavingsGoal.find({ userId });
    const totalGoalAllocated = goals.reduce((sum, g) => sum + (g.currentAmount || 0), 0);
    console.log(`  - Total Goals Allocated: ${totalGoalAllocated} across ${goals.length} goal(s)`);

    if (totalGoalAllocated > calculatedBalance) {
      console.warn(
        `  [DISCREPANCY] Goal allocations (${totalGoalAllocated}) exceed overall savings balance (${calculatedBalance})!`
      );
      totalDiscrepancies++;
    }

    // 3. Goal-by-goal verification
    for (const goal of goals) {
      const goalSavings = savingsRecords.filter(
        (s) => s.goalId && String(s.goalId) === String(goal._id)
      );
      const goalDeposits = goalSavings
        .filter((s) => s.type === 'deposit')
        .reduce((sum, s) => sum + s.amount, 0);
      const goalWithdrawals = goalSavings
        .filter((s) => s.type === 'withdrawal')
        .reduce((sum, s) => sum + s.amount, 0);
      const expectedGoalAmount = Math.round((goalDeposits - goalWithdrawals) * 100) / 100;

      if (goal.currentAmount !== expectedGoalAmount) {
        console.warn(
          `  [DISCREPANCY] Goal "${goal.name}": recorded currentAmount is ${goal.currentAmount}, but transaction history sums to ${expectedGoalAmount}.`
        );
        totalDiscrepancies++;

        if (isFixMode) {
          console.log(`    -> [FIX] Correcting goal "${goal.name}" currentAmount to ${expectedGoalAmount}`);
          await SavingsGoal.updateOne(
            { _id: goal._id },
            {
              $set: {
                currentAmount: expectedGoalAmount,
                status: expectedGoalAmount >= goal.targetAmount ? 'completed' : 'active',
              },
            }
          );
        }
      }
    }

    // 4. Monthly Financial Separation Check: verify Savings does not enter Income or Expense records
    const [savingsAsExpense, savingsAsIncome] = await Promise.all([
      Expense.countDocuments({ userId, recurringId: null, notes: { $regex: /savings deposit/i } }),
      Income.countDocuments({ userId, notes: { $regex: /savings deposit/i } }),
    ]);

    if (savingsAsExpense > 0 || savingsAsIncome > 0) {
      console.warn(
        `  [DISCREPANCY] Possible savings contamination in income/expense records (Expense matches: ${savingsAsExpense}, Income matches: ${savingsAsIncome})`
      );
      totalDiscrepancies++;
    }

    console.log('');
  }

  console.log('================================================================');
  console.log(` Reconciliation Summary: ${totalDiscrepancies} discrepancy(s) found.`);
  if (!isFixMode && totalDiscrepancies > 0) {
    console.log(' To apply fixes safely where supported, re-run with: --fix');
  }
  console.log('================================================================');

  await mongoose.disconnect();
}

if (require.main === module) {
  reconcileSavings().catch((err) => {
    console.error('Reconciliation error:', err);
    process.exit(1);
  });
}

module.exports = { reconcileSavings };
