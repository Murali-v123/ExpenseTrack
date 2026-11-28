const { Savings } = require('../models/Savings');
const { SavingsGoal } = require('../models/SavingsGoal');
const { Income } = require('../models/Income');
const { Expense } = require('../models/Expense');
const User = require('../models/User');

// Helper to compute user's total savings balance (deposits - withdrawals)
const calculateUserSavingsBalance = async (userId) => {
  const result = await Savings.aggregate([
    { $match: { userId } },
    {
      $group: {
        _id: null,
        totalDeposits: {
          $sum: { $cond: [{ $eq: ['$type', 'deposit'] }, '$amount', 0] },
        },
        totalWithdrawals: {
          $sum: { $cond: [{ $eq: ['$type', 'withdrawal'] }, '$amount', 0] },
        },
      },
    },
  ]);

  if (!result || result.length === 0) {
    return { totalDeposits: 0, totalWithdrawals: 0, balance: 0 };
  }

  const deposits = result[0].totalDeposits || 0;
  const withdrawals = result[0].totalWithdrawals || 0;
  return {
    totalDeposits: deposits,
    totalWithdrawals: withdrawals,
    balance: Math.max(0, deposits - withdrawals),
  };
};

// @desc    Add savings (Deposit into general savings or specific goal)
// @route   POST /api/savings/deposit
// @access  Private
const createDeposit = async (req, res, next) => {
  try {
    const { amount, date, note, goalId } = req.body;

    const numAmount = Number(amount);
    if (!numAmount || numAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid deposit amount greater than 0',
      });
    }

    let goal = null;
    if (goalId) {
      goal = await SavingsGoal.findOne({ _id: goalId, userId: req.user._id });
      if (!goal) {
        return res.status(404).json({
          success: false,
          message: 'Selected savings goal was not found',
        });
      }
    }

    // Create the savings deposit record
    const savingsRecord = await Savings.create({
      userId: req.user._id,
      amount: numAmount,
      date: date ? new Date(date) : new Date(),
      type: 'deposit',
      note: note ? note.trim() : (goal ? `Deposit to goal: ${goal.name}` : 'General savings deposit'),
      goalId: goal ? goal._id : null,
    });

    // If tied to a goal, increment goal's current amount
    if (goal) {
      goal.currentAmount = (goal.currentAmount || 0) + numAmount;
      if (goal.currentAmount >= goal.targetAmount && goal.status === 'active') {
        goal.status = 'completed';
      }
      await goal.save();
    }

    const { balance, totalDeposits, totalWithdrawals } = await calculateUserSavingsBalance(req.user._id);

    res.status(201).json({
      success: true,
      message: goal ? `Added ₹${numAmount} to goal "${goal.name}"` : 'Savings deposited successfully',
      record: savingsRecord,
      savingsBalance: balance,
      totalDeposits,
      totalWithdrawals,
      goal: goal || null,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Withdraw savings (From general savings or specific goal)
// @route   POST /api/savings/withdraw
// @access  Private
const createWithdrawal = async (req, res, next) => {
  try {
    const { amount, date, note, goalId } = req.body;

    const numAmount = Number(amount);
    if (!numAmount || numAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid withdrawal amount greater than 0',
      });
    }

    // Check available general balance
    const { balance } = await calculateUserSavingsBalance(req.user._id);
    if (numAmount > balance) {
      return res.status(400).json({
        success: false,
        message: `Insufficient savings balance. You have ₹${balance.toLocaleString('en-IN')} available.`,
      });
    }

    let goal = null;
    if (goalId) {
      goal = await SavingsGoal.findOne({ _id: goalId, userId: req.user._id });
      if (!goal) {
        return res.status(404).json({
          success: false,
          message: 'Selected savings goal was not found',
        });
      }
      if (numAmount > goal.currentAmount) {
        return res.status(400).json({
          success: false,
          message: `Cannot withdraw more than current goal amount (₹${goal.currentAmount.toLocaleString('en-IN')})`,
        });
      }
    }

    // Create withdrawal record
    const savingsRecord = await Savings.create({
      userId: req.user._id,
      amount: numAmount,
      date: date ? new Date(date) : new Date(),
      type: 'withdrawal',
      note: note ? note.trim() : (goal ? `Withdrawal from goal: ${goal.name}` : 'General savings withdrawal'),
      goalId: goal ? goal._id : null,
    });

    // If withdrawing from goal, decrement goal balance
    if (goal) {
      goal.currentAmount = Math.max(0, (goal.currentAmount || 0) - numAmount);
      if (goal.status === 'completed' && goal.currentAmount < goal.targetAmount) {
        goal.status = 'active';
      }
      await goal.save();
    }

    const updated = await calculateUserSavingsBalance(req.user._id);

    res.status(201).json({
      success: true,
      message: goal ? `Withdrew ₹${numAmount} from goal "${goal.name}"` : 'Savings withdrawn successfully',
      record: savingsRecord,
      savingsBalance: updated.balance,
      totalDeposits: updated.totalDeposits,
      totalWithdrawals: updated.totalWithdrawals,
      goal: goal || null,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get savings balance and overview
// @route   GET /api/savings/balance
// @access  Private
const getSavingsBalance = async (req, res, next) => {
  try {
    const [savingsResult, goalsAggregate] = await Promise.all([
      calculateUserSavingsBalance(req.user._id),
      SavingsGoal.aggregate([
        { $match: { userId: req.user._id } },
        {
          $group: {
            _id: null,
            totalGoalAllocated: { $sum: '$currentAmount' },
            activeGoalsCount: {
              $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] },
            },
            completedGoalsCount: {
              $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] },
            },
          },
        },
      ]),
    ]);

    const { balance, totalDeposits, totalWithdrawals } = savingsResult;
    const totalGoalAllocated = goalsAggregate.length > 0 ? goalsAggregate[0].totalGoalAllocated : 0;
    const activeGoalsCount = goalsAggregate.length > 0 ? goalsAggregate[0].activeGoalsCount : 0;
    const completedGoalsCount = goalsAggregate.length > 0 ? goalsAggregate[0].completedGoalsCount : 0;
    const generalSavings = Math.max(0, balance - totalGoalAllocated);

    res.status(200).json({
      success: true,
      balance,
      totalDeposits,
      totalWithdrawals,
      totalGoalAllocated,
      generalSavings,
      goalsCount: activeGoalsCount + completedGoalsCount,
      activeGoalsCount,
      completedGoalsCount,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get savings transaction history
// @route   GET /api/savings/history
// @access  Private
const getSavingsHistory = async (req, res, next) => {
  try {
    const { type, goalId, month, year, page = 1, limit = 50 } = req.query;

    const query = { userId: req.user._id };

    if (type && (type === 'deposit' || type === 'withdrawal')) {
      query.type = type;
    }

    if (goalId === 'general') {
      query.goalId = null;
    } else if (goalId) {
      query.goalId = goalId;
    }

    if (month && year) {
      const m = parseInt(month, 10);
      const y = parseInt(year, 10);
      const startOfMonth = new Date(y, m - 1, 1);
      const endOfMonth = new Date(y, m, 0, 23, 59, 59, 999);
      query.date = { $gte: startOfMonth, $lte: endOfMonth };
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));
    const skip = (pageNum - 1) * limitNum;

    const [transactions, totalCount] = await Promise.all([
      Savings.find(query)
        .populate('goalId', 'name category icon')
        .sort({ date: -1, _id: -1 })
        .skip(skip)
        .limit(limitNum),
      Savings.countDocuments(query),
    ]);

    res.status(200).json({
      success: true,
      count: transactions.length,
      totalCount,
      totalPages: Math.ceil(totalCount / limitNum),
      currentPage: pageNum,
      transactions,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete a savings transaction (with balance safety)
// @route   DELETE /api/savings/:id
// @access  Private
const deleteSavingsRecord = async (req, res, next) => {
  try {
    const record = await Savings.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!record) {
      return res.status(404).json({
        success: false,
        message: 'Savings transaction not found',
      });
    }

    // If it was linked to a goal, reverse its effect on goal amount
    if (record.goalId) {
      const goal = await SavingsGoal.findOne({ _id: record.goalId, userId: req.user._id });
      if (goal) {
        if (record.type === 'deposit') {
          goal.currentAmount = Math.max(0, (goal.currentAmount || 0) - record.amount);
          if (goal.status === 'completed' && goal.currentAmount < goal.targetAmount) {
            goal.status = 'active';
          }
        } else if (record.type === 'withdrawal') {
          goal.currentAmount = (goal.currentAmount || 0) + record.amount;
        }
        await goal.save();
      }
    }

    await Savings.deleteOne({ _id: record._id });

    const updated = await calculateUserSavingsBalance(req.user._id);

    res.status(200).json({
      success: true,
      message: 'Savings record deleted successfully',
      id: req.params.id,
      savingsBalance: updated.balance,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createDeposit,
  createWithdrawal,
  getSavingsBalance,
  getSavingsHistory,
  deleteSavingsRecord,
  calculateUserSavingsBalance,
};
