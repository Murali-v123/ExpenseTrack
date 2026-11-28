const mongoose = require('mongoose');
const { Savings } = require('../models/Savings');
const { SavingsGoal } = require('../models/SavingsGoal');
const { validateAmount, isValidObjectId, parseValidDate } = require('../utils/money');

/**
 * Helper to compute user's total savings balance (deposits - withdrawals)
 * Addendum 1: Math.max(0,...) clamping is removed; returns real value + inconsistent: true if < 0.
 */
const calculateUserSavingsBalance = async (userId, session = null) => {
  const aggregateQuery = Savings.aggregate([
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

  if (session) {
    aggregateQuery.session(session);
  }

  const result = await aggregateQuery;

  if (!result || result.length === 0) {
    return { totalDeposits: 0, totalWithdrawals: 0, balance: 0, inconsistent: false };
  }

  const deposits = Math.round((result[0].totalDeposits || 0) * 100) / 100;
  const withdrawals = Math.round((result[0].totalWithdrawals || 0) * 100) / 100;
  const rawBalance = Math.round((deposits - withdrawals) * 100) / 100;

  return {
    totalDeposits: deposits,
    totalWithdrawals: withdrawals,
    balance: rawBalance,
    inconsistent: rawBalance < 0,
  };
};

/**
 * Helper to get general savings (total balance - sum of goal current amounts)
 * Addendum 1: general withdrawals limited to generalSavings = totalBalance - sum(goal.currentAmount)
 */
const calculateGeneralSavings = async (userId, session = null) => {
  const [savingsSummary, goals] = await Promise.all([
    calculateUserSavingsBalance(userId, session),
    SavingsGoal.find({ userId }).session(session),
  ]);

  const totalGoalAllocated = goals.reduce((sum, g) => sum + (g.currentAmount || 0), 0);
  const roundedAllocated = Math.round(totalGoalAllocated * 100) / 100;
  const generalSavings = Math.round((savingsSummary.balance - roundedAllocated) * 100) / 100;

  return {
    ...savingsSummary,
    totalGoalAllocated: roundedAllocated,
    generalSavings,
    inconsistent: savingsSummary.inconsistent || generalSavings < 0,
    goals,
  };
};

// @desc    Add savings (Deposit into general savings or specific goal)
// @route   POST /api/savings/deposit
// @access  Private
const createDeposit = async (req, res, next) => {
  const session = await mongoose.startSession();
  let inTransaction = false;

  try {
    try {
      session.startTransaction();
      inTransaction = true;
    } catch {
      inTransaction = false;
    }

    const { amount, date, note, goalId } = req.body;

    const amountVal = validateAmount(amount);
    if (!amountVal.valid) {
      if (inTransaction) await session.abortTransaction();
      session.endSession();
      return res.status(400).json({ success: false, message: amountVal.error });
    }

    let goal = null;
    if (goalId) {
      if (!isValidObjectId(goalId)) {
        if (inTransaction) await session.abortTransaction();
        session.endSession();
        return res.status(400).json({ success: false, message: 'Invalid goal ID format' });
      }

      goal = await SavingsGoal.findOne({ _id: goalId, userId: req.user._id }).session(
        inTransaction ? session : null
      );
      if (!goal) {
        if (inTransaction) await session.abortTransaction();
        session.endSession();
        return res.status(404).json({ success: false, message: 'Selected savings goal was not found' });
      }
    }

    const validDate = parseValidDate(date) || new Date();

    const [savingsRecord] = await Savings.create(
      [
        {
          userId: req.user._id,
          amount: amountVal.amount,
          date: validDate,
          type: 'deposit',
          note: note && typeof note === 'string' ? note.trim().slice(0, 200) : (goal ? `Deposit to goal: ${goal.name}` : 'General savings deposit'),
          goalId: goal ? goal._id : null,
        },
      ],
      inTransaction ? { session } : {}
    );

    if (goal) {
      goal.currentAmount = Math.round(((goal.currentAmount || 0) + amountVal.amount) * 100) / 100;
      if (goal.currentAmount >= goal.targetAmount && goal.status === 'active') {
        goal.status = 'completed';
      }
      await goal.save(inTransaction ? { session } : {});
    }

    if (inTransaction) {
      await session.commitTransaction();
    }
    session.endSession();

    const updated = await calculateUserSavingsBalance(req.user._id);

    // No hard-coded rupee symbol in server messages (Addendum 4)
    res.status(201).json({
      success: true,
      message: goal ? `Added ${amountVal.amount} to goal "${goal.name}"` : 'Savings deposited successfully',
      record: savingsRecord,
      savingsBalance: updated.balance,
      inconsistent: updated.inconsistent,
      totalDeposits: updated.totalDeposits,
      totalWithdrawals: updated.totalWithdrawals,
      goal: goal || null,
    });
  } catch (error) {
    if (inTransaction) {
      await session.abortTransaction().catch(() => {});
    }
    session.endSession();
    next(error);
  }
};

// @desc    Withdraw savings (From general savings or specific goal)
// @route   POST /api/savings/withdraw
// @access  Private
// Addendum 1: general withdrawals limited to generalSavings = totalBalance - sum(goal.currentAmount)
// goal withdrawals limited to that goal's currentAmount and overall balance
const createWithdrawal = async (req, res, next) => {
  const session = await mongoose.startSession();
  let inTransaction = false;

  try {
    try {
      session.startTransaction();
      inTransaction = true;
    } catch {
      inTransaction = false;
    }

    const { amount, date, note, goalId } = req.body;

    const amountVal = validateAmount(amount);
    if (!amountVal.valid) {
      if (inTransaction) await session.abortTransaction();
      session.endSession();
      return res.status(400).json({ success: false, message: amountVal.error });
    }

    const numAmount = amountVal.amount;
    const generalDetails = await calculateGeneralSavings(
      req.user._id,
      inTransaction ? session : null
    );

    // 1. Overall balance check
    if (numAmount > generalDetails.balance) {
      if (inTransaction) await session.abortTransaction();
      session.endSession();
      return res.status(400).json({
        success: false,
        message: `Insufficient savings balance. You have ${generalDetails.balance} available.`,
      });
    }

    let goal = null;
    if (goalId) {
      if (!isValidObjectId(goalId)) {
        if (inTransaction) await session.abortTransaction();
        session.endSession();
        return res.status(400).json({ success: false, message: 'Invalid goal ID format' });
      }

      goal = await SavingsGoal.findOne({ _id: goalId, userId: req.user._id }).session(
        inTransaction ? session : null
      );

      if (!goal) {
        if (inTransaction) await session.abortTransaction();
        session.endSession();
        return res.status(404).json({ success: false, message: 'Selected savings goal was not found' });
      }

      // Addendum 1: Goal withdrawal limited to goal's currentAmount and overall balance
      if (numAmount > goal.currentAmount) {
        if (inTransaction) await session.abortTransaction();
        session.endSession();
        return res.status(400).json({
          success: false,
          message: `Cannot withdraw more than current goal amount (${goal.currentAmount})`,
        });
      }
    } else {
      // Addendum 1: General withdrawal limited to generalSavings = totalBalance - sum(goal.currentAmount)
      if (numAmount > generalDetails.generalSavings) {
        if (inTransaction) await session.abortTransaction();
        session.endSession();
        return res.status(400).json({
          success: false,
          message: `Cannot withdraw more than available unallocated general savings (${generalDetails.generalSavings}). Other funds are locked in savings goals.`,
        });
      }
    }

    const validDate = parseValidDate(date) || new Date();

    const [savingsRecord] = await Savings.create(
      [
        {
          userId: req.user._id,
          amount: numAmount,
          date: validDate,
          type: 'withdrawal',
          note: note && typeof note === 'string' ? note.trim().slice(0, 200) : (goal ? `Withdrawal from goal: ${goal.name}` : 'General savings withdrawal'),
          goalId: goal ? goal._id : null,
        },
      ],
      inTransaction ? { session } : {}
    );

    if (goal) {
      // Conditional atomic update on goal
      const updatedGoal = await SavingsGoal.findOneAndUpdate(
        {
          _id: goal._id,
          userId: req.user._id,
          currentAmount: { $gte: numAmount },
        },
        {
          $inc: { currentAmount: -numAmount },
        },
        {
          new: true,
          session: inTransaction ? session : null,
        }
      );

      if (!updatedGoal) {
        if (inTransaction) await session.abortTransaction();
        session.endSession();
        return res.status(400).json({
          success: false,
          message: 'Concurrent goal withdrawal detected or insufficient goal balance.',
        });
      }

      if (updatedGoal.status === 'completed' && updatedGoal.currentAmount < updatedGoal.targetAmount) {
        updatedGoal.status = 'active';
        await updatedGoal.save(inTransaction ? { session } : {});
      }
      goal = updatedGoal;
    }

    if (inTransaction) {
      await session.commitTransaction();
    }
    session.endSession();

    const updated = await calculateUserSavingsBalance(req.user._id);

    // No hardcoded rupee symbol
    res.status(201).json({
      success: true,
      message: goal ? `Withdrew ${numAmount} from goal "${goal.name}"` : 'Savings withdrawn successfully',
      record: savingsRecord,
      savingsBalance: updated.balance,
      inconsistent: updated.inconsistent,
      totalDeposits: updated.totalDeposits,
      totalWithdrawals: updated.totalWithdrawals,
      goal: goal || null,
    });
  } catch (error) {
    if (inTransaction) {
      await session.abortTransaction().catch(() => {});
    }
    session.endSession();
    next(error);
  }
};

// @desc    Get savings balance and overview
// @route   GET /api/savings/balance
// @access  Private
const getSavingsBalance = async (req, res, next) => {
  try {
    const generalDetails = await calculateGeneralSavings(req.user._id);

    const activeGoalsCount = generalDetails.goals.filter((g) => g.status === 'active').length;
    const completedGoalsCount = generalDetails.goals.filter((g) => g.status === 'completed').length;

    res.status(200).json({
      success: true,
      balance: generalDetails.balance,
      inconsistent: generalDetails.inconsistent,
      totalDeposits: generalDetails.totalDeposits,
      totalWithdrawals: generalDetails.totalWithdrawals,
      totalGoalAllocated: generalDetails.totalGoalAllocated,
      generalSavings: generalDetails.generalSavings,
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
// Addendum 1: deleting a savings record that would make overall balance or a goal negative returns 409
const deleteSavingsRecord = async (req, res, next) => {
  const session = await mongoose.startSession();
  let inTransaction = false;

  try {
    if (!isValidObjectId(req.params.id)) {
      session.endSession();
      return res.status(400).json({ success: false, message: 'Invalid savings ID format' });
    }

    try {
      session.startTransaction();
      inTransaction = true;
    } catch {
      inTransaction = false;
    }

    const record = await Savings.findOne({
      _id: req.params.id,
      userId: req.user._id,
    }).session(inTransaction ? session : null);

    if (!record) {
      if (inTransaction) await session.abortTransaction();
      session.endSession();
      return res.status(404).json({
        success: false,
        message: 'Savings transaction not found',
      });
    }

    // Safety checks: deleting deposit reduces total balance
    if (record.type === 'deposit') {
      const currentSavings = await calculateUserSavingsBalance(
        req.user._id,
        inTransaction ? session : null
      );

      if (currentSavings.balance - record.amount < 0) {
        if (inTransaction) await session.abortTransaction();
        session.endSession();
        return res.status(409).json({
          success: false,
          conflict: true,
          message: 'Deleting this deposit would cause the overall savings balance to become negative.',
        });
      }

      if (record.goalId) {
        const goal = await SavingsGoal.findOne({
          _id: record.goalId,
          userId: req.user._id,
        }).session(inTransaction ? session : null);

        if (goal && (goal.currentAmount - record.amount < 0)) {
          if (inTransaction) await session.abortTransaction();
          session.endSession();
          return res.status(409).json({
            success: false,
            conflict: true,
            message: `Deleting this deposit would cause goal "${goal.name}" balance to become negative.`,
          });
        }

        if (goal) {
          goal.currentAmount = Math.round((goal.currentAmount - record.amount) * 100) / 100;
          if (goal.status === 'completed' && goal.currentAmount < goal.targetAmount) {
            goal.status = 'active';
          }
          await goal.save(inTransaction ? { session } : {});
        }
      }
    } else if (record.type === 'withdrawal' && record.goalId) {
      // Reversing a withdrawal increases goal balance
      const goal = await SavingsGoal.findOne({
        _id: record.goalId,
        userId: req.user._id,
      }).session(inTransaction ? session : null);

      if (goal) {
        goal.currentAmount = Math.round((goal.currentAmount + record.amount) * 100) / 100;
        await goal.save(inTransaction ? { session } : {});
      }
    }

    await Savings.deleteOne({ _id: record._id }).session(inTransaction ? session : null);

    if (inTransaction) {
      await session.commitTransaction();
    }
    session.endSession();

    const updated = await calculateUserSavingsBalance(req.user._id);

    res.status(200).json({
      success: true,
      message: 'Savings record deleted successfully',
      id: req.params.id,
      savingsBalance: updated.balance,
      inconsistent: updated.inconsistent,
    });
  } catch (error) {
    if (inTransaction) {
      await session.abortTransaction().catch(() => {});
    }
    session.endSession();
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
