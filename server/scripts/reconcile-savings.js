/**
 * Savings & Financial Reconciliation Utility (Phase 2.8)
 *
 * Compares:
 * - Savings ledger (deposits vs withdrawals in integer paise)
 * - SavingsControl document against ledger totals
 * - Goal currentAmount sums vs allocatedPaise and goal-linked transactions
 * - Checks for savings contamination inside Income/Expense collections
 *
 * Mode: Default is 'dry-run'.
 * Use '--fix' to repair SavingsControl sync or mark unrecoverable invariant violations.
 * Never silently clamps negative or over-allocated states to 0.
 * Never prints user emails or private financial details in operational logs.
 */

const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');
const { assertSafeDatabase } = require('./_guard');
const { toPaise, fromPaise } = require('../utils/money');

if (process.env.ENV_FILE) {
  dotenv.config({ path: process.env.ENV_FILE });
} else if (require.main === module) {
  dotenv.config({ path: path.resolve(__dirname, '../.env.example') });
}

const { Income } = require('../models/Income');
const { Expense } = require('../models/Expense');
const { Savings } = require('../models/Savings');
const { SavingsGoal } = require('../models/SavingsGoal');
const { SavingsControl } = require('../models/SavingsControl');
const User = require('../models/User');

/**
 * Programmatic reconciliation runner (safe to run inside connected DB or scheduler).
 */
async function reconcileAllUsers({ fix = false, logger = console } = {}) {
  const users = await User.find({}).select('_id').lean();
  const report = {
    checkedAt: new Date().toISOString(),
    fixMode: fix,
    usersChecked: users.length,
    totalDiscrepancies: 0,
    discrepancies: [],
  };

  for (const user of users) {
    const userId = user._id;
    const [savingsRecords, goals, control, savingsAsExpense, savingsAsIncome] = await Promise.all([
      Savings.find({ userId }).lean(),
      SavingsGoal.find({ userId }).lean(),
      SavingsControl.findOne({ userId }),
      Expense.countDocuments({ userId, recurringId: null, notes: { $regex: /savings deposit/i } }),
      Income.countDocuments({ userId, notes: { $regex: /savings deposit/i } }),
    ]);

    const depositsPaise = savingsRecords
      .filter((s) => s.type === 'deposit')
      .reduce((sum, s) => sum + toPaise(s.amount), 0);
    const withdrawalsPaise = savingsRecords
      .filter((s) => s.type === 'withdrawal')
      .reduce((sum, s) => sum + toPaise(s.amount), 0);
    const expectedTotalPaise = depositsPaise - withdrawalsPaise;
    const expectedAllocatedPaise = goals.reduce((sum, g) => sum + toPaise(g.currentAmount || 0), 0);

    const hasInvariantViolation =
      expectedTotalPaise < 0 ||
      expectedAllocatedPaise < 0 ||
      expectedAllocatedPaise > expectedTotalPaise;

    if (expectedTotalPaise < 0) {
      report.totalDiscrepancies++;
      report.discrepancies.push({
        userId: String(userId),
        type: 'NEGATIVE_LEDGER',
        detail: `Net savings ledger is negative (${expectedTotalPaise} paise)`,
      });
    }

    if (expectedAllocatedPaise > expectedTotalPaise) {
      report.totalDiscrepancies++;
      report.discrepancies.push({
        userId: String(userId),
        type: 'OVERALLOCATED_GOALS',
        detail: `Goal allocations (${expectedAllocatedPaise} paise) exceed net ledger (${expectedTotalPaise} paise)`,
      });
    }

    if (!control) {
      report.totalDiscrepancies++;
      report.discrepancies.push({
        userId: String(userId),
        type: 'MISSING_CONTROL',
        detail: 'Missing SavingsControl document',
      });
      if (fix) {
        await SavingsControl.create({
          userId,
          totalPaise: expectedTotalPaise,
          allocatedPaise: expectedAllocatedPaise,
          inconsistent: hasInvariantViolation,
          inconsistentReason: hasInvariantViolation ? 'Detected by reconcile-savings' : '',
        });
      }
    } else if (
      control.totalPaise !== expectedTotalPaise ||
      control.allocatedPaise !== expectedAllocatedPaise ||
      Boolean(control.inconsistent) !== hasInvariantViolation
    ) {
      report.totalDiscrepancies++;
      report.discrepancies.push({
        userId: String(userId),
        type: 'CONTROL_DRIFT',
        detail: `Stored (${control.totalPaise}p / ${control.allocatedPaise}p) != Expected (${expectedTotalPaise}p / ${expectedAllocatedPaise}p)`,
      });
      if (fix) {
        control.totalPaise = expectedTotalPaise;
        control.allocatedPaise = expectedAllocatedPaise;
        control.inconsistent = hasInvariantViolation;
        control.inconsistentReason = hasInvariantViolation ? 'Detected by reconcile-savings' : '';
        await control.save();
      }
    }

    // Goal-by-goal check against explicit goal-linked transactions
    for (const goal of goals) {
      const goalSavings = savingsRecords.filter(
        (s) => s.goalId && String(s.goalId) === String(goal._id)
      );
      const goalDeposits = goalSavings
        .filter((s) => s.type === 'deposit')
        .reduce((sum, s) => sum + toPaise(s.amount), 0);
      const goalWithdrawals = goalSavings
        .filter((s) => s.type === 'withdrawal')
        .reduce((sum, s) => sum + toPaise(s.amount), 0);
      const expectedGoalPaise = goalDeposits - goalWithdrawals;
      const recordedGoalPaise = toPaise(goal.currentAmount || 0);

      if (goalSavings.length > 0 && recordedGoalPaise !== expectedGoalPaise) {
        report.totalDiscrepancies++;
        report.discrepancies.push({
          userId: String(userId),
          type: 'GOAL_DRIFT',
          goalId: String(goal._id),
          detail: `Goal recorded ${recordedGoalPaise}p != goal-linked transactions ${expectedGoalPaise}p`,
        });
        if (fix && expectedGoalPaise >= 0) {
          await SavingsGoal.updateOne(
            { _id: goal._id },
            {
              $set: {
                currentAmount: fromPaise(expectedGoalPaise),
                status: expectedGoalPaise >= toPaise(goal.targetAmount) ? 'completed' : 'active',
              },
            }
          );
        }
      }
    }

    if (savingsAsExpense > 0 || savingsAsIncome > 0) {
      report.totalDiscrepancies++;
      report.discrepancies.push({
        userId: String(userId),
        type: 'LEDGER_CONTAMINATION',
        detail: `Expense matches: ${savingsAsExpense}, Income matches: ${savingsAsIncome}`,
      });
    }
  }

  if (report.totalDiscrepancies > 0) {
    logger.warn(`[Reconcile] Detected ${report.totalDiscrepancies} discrepancy(s) across ${users.length} user(s).`);
  }

  return report;
}

async function reconcileSavings() {
  const isFixMode = process.argv.includes('--fix');
  const mongoURI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/expensetrack';

  assertSafeDatabase('reconcile-savings');

  console.log('================================================================');
  console.log(` ExpenseTrack Savings & Financial Reconciliation (${isFixMode ? 'FIX MODE' : 'DRY RUN'})`);
  console.log('================================================================');

  await mongoose.connect(mongoURI);
  const report = await reconcileAllUsers({ fix: isFixMode });

  console.log(`Checked ${report.usersChecked} user(s). Discrepancies found: ${report.totalDiscrepancies}`);
  for (const d of report.discrepancies) {
    console.warn(`  [${d.type}] user=${d.userId} - ${d.detail}`);
  }
  if (!isFixMode && report.totalDiscrepancies > 0) {
    console.log(' To apply safe repairs where supported, re-run with: --fix');
  }

  await mongoose.disconnect();
  return report;
}

if (require.main === module) {
  reconcileSavings().catch((err) => {
    console.error('Reconciliation error:', err);
    process.exit(1);
  });
}

module.exports = { reconcileSavings, reconcileAllUsers };
