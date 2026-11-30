const mongoose = require('mongoose');
const { Savings } = require('../models/Savings');
const { SavingsGoal } = require('../models/SavingsGoal');
const savingsService = require('../services/savingsService');
const { validateAmount, isValidObjectId, parseValidDate } = require('../utils/money');

/**
 * Helper to compute user's total savings balance via savingsService
 */
const calculateUserSavingsBalance = async (userId) => {
  const summary = await savingsService.getSummary(userId);
  return {
    totalDeposits: summary.totalDeposits,
    totalWithdrawals: summary.totalWithdrawals,
    balance: summary.balance,
    inconsistent: summary.inconsistent,
  };
};

/**
 * Helper to get general savings via savingsService
 */
const calculateGeneralSavings = async (userId) => {
  const [summary, goals] = await Promise.all([
    savingsService.getSummary(userId),
    SavingsGoal.find({ userId }),
  ]);

  return {
    ...summary,
    goals,
  };
};

// @desc    Add savings (Deposit into general savings or specific goal)
// @route   POST /api/savings/deposit
// @access  Private
const createDeposit = async (req, res, next) => {
  try {
    const { amount, date, note, goalId } = req.body;

    const amountVal = validateAmount(amount);
    if (!amountVal.valid) {
      return res.status(400).json({ success: false, message: amountVal.error });
    }

    if (goalId && !isValidObjectId(goalId)) {
      return res.status(400).json({ success: false, message: 'Invalid goal ID format' });
    }

    const validDate = parseValidDate(date) || new Date();
    const cleanNote = note && typeof note === 'string' ? note.trim().slice(0, 200) : '';

    const { savings, goal } = await savingsService.recordDeposit(req.user._id, {
      amount: amountVal.amount,
      date: validDate,
      note: cleanNote || (goalId ? 'Goal deposit' : 'General savings deposit'),
      goalId: goalId || null,
    });

    const summary = await savingsService.getSummary(req.user._id);

    res.status(201).json({
      success: true,
      message: goal ? `Added ${amountVal.amount} to goal "${goal.name}"` : 'Savings deposited successfully',
      record: savings,
      savingsBalance: summary.balance,
      inconsistent: summary.inconsistent,
      totalDeposits: summary.totalDeposits,
      totalWithdrawals: summary.totalWithdrawals,
      goal: goal || null,
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ success: false, message: error.message });
    }
    next(error);
  }
};

// @desc    Withdraw savings (From general savings or specific goal)
// @route   POST /api/savings/withdraw
// @access  Private
const createWithdrawal = async (req, res, next) => {
  try {
    const { amount, date, note, goalId } = req.body;

    const amountVal = validateAmount(amount);
    if (!amountVal.valid) {
      return res.status(400).json({ success: false, message: amountVal.error });
    }

    if (goalId && !isValidObjectId(goalId)) {
      return res.status(400).json({ success: false, message: 'Invalid goal ID format' });
    }

    const validDate = parseValidDate(date) || new Date();
    const cleanNote = note && typeof note === 'string' ? note.trim().slice(0, 200) : '';

    const { savings, goal } = await savingsService.recordWithdrawal(req.user._id, {
      amount: amountVal.amount,
      date: validDate,
      note: cleanNote || (goalId ? 'Goal withdrawal' : 'General savings withdrawal'),
      goalId: goalId || null,
    });

    const summary = await savingsService.getSummary(req.user._id);

    res.status(201).json({
      success: true,
      message: goal ? `Withdrew ${amountVal.amount} from goal "${goal.name}"` : 'Savings withdrawn successfully',
      record: savings,
      savingsBalance: summary.balance,
      inconsistent: summary.inconsistent,
      totalDeposits: summary.totalDeposits,
      totalWithdrawals: summary.totalWithdrawals,
      goal: goal || null,
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ success: false, message: error.message });
    }
    next(error);
  }
};

// @desc    Get current savings summary and balance breakdown
// @route   GET /api/savings/balance
// @access  Private
const getSavingsBalance = async (req, res, next) => {
  try {
    const [generalDetails, goals] = await Promise.all([
      savingsService.getSummary(req.user._id),
      SavingsGoal.find({ userId: req.user._id }).sort({ createdAt: -1 }),
    ]);

    const activeGoals = goals.filter((g) => g.status === 'active');
    const completedGoals = goals.filter((g) => g.status === 'completed');

    res.status(200).json({
      success: true,
      balance: generalDetails.balance,
      totalDeposits: generalDetails.totalDeposits,
      totalWithdrawals: generalDetails.totalWithdrawals,
      totalGoalAllocated: generalDetails.totalGoalAllocated,
      generalSavings: generalDetails.generalSavings,
      inconsistent: generalDetails.inconsistent,
      totalGoals: goals.length,
      activeGoalsCount: activeGoals.length,
      completedGoalsCount: completedGoals.length,
      goals,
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
    } else if (goalId && isValidObjectId(goalId)) {
      query.goalId = goalId;
    }

    if (month && year) {
      const m = parseInt(month, 10);
      const y = parseInt(year, 10);
      if (m >= 1 && m <= 12 && y >= 1900 && y <= 2100) {
        const startOfMonth = new Date(y, m - 1, 1);
        const endOfMonth = new Date(y, m, 0, 23, 59, 59, 999);
        query.date = { $gte: startOfMonth, $lte: endOfMonth };
      }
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
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid savings ID format' });
    }

    await savingsService.deleteSavingsEntry(req.user._id, req.params.id);

    const summary = await savingsService.getSummary(req.user._id);

    res.status(200).json({
      success: true,
      message: 'Savings record deleted successfully',
      id: req.params.id,
      savingsBalance: summary.balance,
      inconsistent: summary.inconsistent,
    });
  } catch (error) {
    if (error.status === 409) {
      return res.status(409).json({
        success: false,
        conflict: true,
        message: error.message,
      });
    }
    if (error.status) {
      return res.status(error.status).json({ success: false, message: error.message });
    }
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
  calculateGeneralSavings,
};
