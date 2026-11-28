const mongoose = require('mongoose');
const { SavingsGoal, GOAL_CATEGORIES } = require('../models/SavingsGoal');
const { Savings } = require('../models/Savings');
const { calculateUserSavingsBalance, calculateGeneralSavings } = require('./savingsController');
const { validateAmount, isValidObjectId, parseValidDate } = require('../utils/money');

// Helper to format goal with calculated metrics
const formatGoal = (goal) => {
  const target = goal.targetAmount || 1;
  const current = goal.currentAmount || 0;
  const progress = Math.min(100, Math.round((current / target) * 1000) / 10);
  const remaining = Math.max(0, Math.round((target - current) * 100) / 100);

  return {
    _id: goal._id,
    userId: goal.userId,
    name: goal.name,
    targetAmount: goal.targetAmount,
    currentAmount: goal.currentAmount,
    targetDate: goal.targetDate,
    description: goal.description || '',
    category: goal.category || 'Other',
    icon: goal.icon || 'piggy-bank',
    status: goal.status,
    progressPercentage: progress,
    remainingAmount: remaining,
    createdAt: goal.createdAt,
    updatedAt: goal.updatedAt,
  };
};

// @desc    Create optional savings goal
// @route   POST /api/savings/goals
// @access  Private
const createGoal = async (req, res, next) => {
  try {
    const { name, targetAmount, targetDate, description, category, icon, initialAmount } = req.body;

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Goal name is required' });
    }

    const targetVal = validateAmount(targetAmount);
    if (!targetVal.valid) {
      return res.status(400).json({ success: false, message: targetVal.error });
    }

    let initAmount = 0;
    if (initialAmount !== undefined && initialAmount !== '') {
      const initVal = validateAmount(initialAmount, { allowZero: true });
      if (!initVal.valid) {
        return res.status(400).json({ success: false, message: initVal.error });
      }
      initAmount = initVal.amount;
    }

    const validTargetDate = parseValidDate(targetDate);

    const goal = await SavingsGoal.create({
      userId: req.user._id,
      name: name.trim().slice(0, 100),
      targetAmount: targetVal.amount,
      currentAmount: 0,
      targetDate: validTargetDate,
      description: description && typeof description === 'string' ? description.trim().slice(0, 500) : '',
      category: category && typeof category === 'string' ? category.trim() : 'Other',
      icon: icon && typeof icon === 'string' ? icon.trim() : 'piggy-bank',
      status: 'active',
    });

    if (initAmount > 0) {
      await Savings.create({
        userId: req.user._id,
        amount: initAmount,
        date: new Date(),
        type: 'deposit',
        note: `Initial deposit for ${goal.name}`,
        goalId: goal._id,
      });

      goal.currentAmount = initAmount;
      if (goal.currentAmount >= goal.targetAmount) {
        goal.status = 'completed';
      }
      await goal.save();
    }

    res.status(201).json({
      success: true,
      message: 'Savings goal created successfully',
      goal: formatGoal(goal),
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all savings goals for user
// @route   GET /api/savings/goals
// @access  Private
const getGoals = async (req, res, next) => {
  try {
    const { status } = req.query;
    const query = { userId: req.user._id };

    if (status && (status === 'active' || status === 'completed')) {
      query.status = status;
    }

    const goals = await SavingsGoal.find(query).sort({ status: 1, createdAt: -1 });

    res.status(200).json({
      success: true,
      count: goals.length,
      goals: goals.map(formatGoal),
      constants: {
        categories: GOAL_CATEGORIES,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single goal by ID with contribution history
// @route   GET /api/savings/goals/:id
// @access  Private
const getGoalById = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid goal ID' });
    }

    const goal = await SavingsGoal.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!goal) {
      return res.status(404).json({
        success: false,
        message: 'Savings goal not found',
      });
    }

    const history = await Savings.find({
      userId: req.user._id,
      goalId: goal._id,
    }).sort({ date: -1 });

    res.status(200).json({
      success: true,
      goal: formatGoal(goal),
      history,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update goal details
// @route   PUT /api/savings/goals/:id
// @access  Private
const updateGoal = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid goal ID' });
    }

    const { name, targetAmount, targetDate, description, category, icon, status } = req.body;

    const goal = await SavingsGoal.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!goal) {
      return res.status(404).json({
        success: false,
        message: 'Savings goal not found',
      });
    }

    if (name && typeof name === 'string') goal.name = name.trim().slice(0, 100);

    if (targetAmount !== undefined) {
      const targetVal = validateAmount(targetAmount);
      if (!targetVal.valid) {
        return res.status(400).json({ success: false, message: targetVal.error });
      }
      goal.targetAmount = targetVal.amount;
      if (goal.currentAmount >= goal.targetAmount) {
        goal.status = 'completed';
      } else if (goal.status === 'completed' && goal.currentAmount < goal.targetAmount) {
        goal.status = 'active';
      }
    }

    if (targetDate) {
      const validDate = parseValidDate(targetDate);
      if (validDate) goal.targetDate = validDate;
    }

    if (description !== undefined) goal.description = typeof description === 'string' ? description.trim().slice(0, 500) : '';
    if (category && typeof category === 'string') goal.category = category.trim();
    if (icon && typeof icon === 'string') goal.icon = icon.trim();
    if (status && ['active', 'completed'].includes(status)) goal.status = status;

    await goal.save();

    res.status(200).json({
      success: true,
      message: 'Savings goal updated successfully',
      goal: formatGoal(goal),
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete goal (Unlinks savings records to general savings to preserve balance history)
// @route   DELETE /api/savings/goals/:id
// @access  Private
const deleteGoal = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid goal ID' });
    }

    const goal = await SavingsGoal.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!goal) {
      return res.status(404).json({
        success: false,
        message: 'Savings goal not found',
      });
    }

    // Safety: Retain savings transaction records by unlinking goalId to null
    // This ensures general savings balance is preserved and not accidentally lost!
    await Savings.updateMany(
      { userId: req.user._id, goalId: goal._id },
      { $set: { goalId: null } }
    );

    await SavingsGoal.deleteOne({ _id: goal._id });

    res.status(200).json({
      success: true,
      message: `Goal "${goal.name}" deleted. Its savings history was safely moved to general savings.`,
      id: req.params.id,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Contribute money to goal
// @route   POST /api/savings/goals/:id/contribute
// @access  Private
const contributeToGoal = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid goal ID' });
    }

    const { amount, date, note } = req.body;
    const amountVal = validateAmount(amount);

    if (!amountVal.valid) {
      return res.status(400).json({
        success: false,
        message: amountVal.error,
      });
    }

    const goal = await SavingsGoal.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!goal) {
      return res.status(404).json({
        success: false,
        message: 'Savings goal not found',
      });
    }

    const validDate = parseValidDate(date) || new Date();

    // Record savings deposit
    const record = await Savings.create({
      userId: req.user._id,
      amount: amountVal.amount,
      date: validDate,
      type: 'deposit',
      note: note && typeof note === 'string' ? note.trim().slice(0, 200) : `Contribution to ${goal.name}`,
      goalId: goal._id,
    });

    goal.currentAmount = Math.round(((goal.currentAmount || 0) + amountVal.amount) * 100) / 100;
    if (goal.currentAmount >= goal.targetAmount) {
      goal.status = 'completed';
    }
    await goal.save();

    const { balance, inconsistent } = await calculateUserSavingsBalance(req.user._id);

    // No hardcoded rupee symbol
    res.status(200).json({
      success: true,
      message: `Successfully contributed ${amountVal.amount} to "${goal.name}"`,
      goal: formatGoal(goal),
      record,
      savingsBalance: balance,
      inconsistent,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Withdraw money from goal
// @route   POST /api/savings/goals/:id/withdraw
// @access  Private
// Addendum 1: goal withdrawals limited to that goal's currentAmount and the overall balance
const withdrawFromGoal = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid goal ID' });
    }

    const { amount, date, note } = req.body;
    const amountVal = validateAmount(amount);

    if (!amountVal.valid) {
      return res.status(400).json({
        success: false,
        message: amountVal.error,
      });
    }

    const goal = await SavingsGoal.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!goal) {
      return res.status(404).json({
        success: false,
        message: 'Savings goal not found',
      });
    }

    const numAmount = amountVal.amount;

    // Check goal balance
    if (numAmount > goal.currentAmount) {
      return res.status(400).json({
        success: false,
        message: `Cannot withdraw more than current goal amount (${goal.currentAmount})`,
      });
    }

    // Check overall balance
    const currentSavings = await calculateUserSavingsBalance(req.user._id);
    if (numAmount > currentSavings.balance) {
      return res.status(400).json({
        success: false,
        message: `Cannot withdraw more than overall savings balance (${currentSavings.balance})`,
      });
    }

    const validDate = parseValidDate(date) || new Date();

    // Record savings withdrawal
    const record = await Savings.create({
      userId: req.user._id,
      amount: numAmount,
      date: validDate,
      type: 'withdrawal',
      note: note && typeof note === 'string' ? note.trim().slice(0, 200) : `Withdrawal from ${goal.name}`,
      goalId: goal._id,
    });

    goal.currentAmount = Math.round((goal.currentAmount - numAmount) * 100) / 100;
    if (goal.status === 'completed' && goal.currentAmount < goal.targetAmount) {
      goal.status = 'active';
    }
    await goal.save();

    const updated = await calculateUserSavingsBalance(req.user._id);

    // No hardcoded rupee symbol
    res.status(200).json({
      success: true,
      message: `Withdrew ${numAmount} from "${goal.name}"`,
      goal: formatGoal(goal),
      record,
      savingsBalance: updated.balance,
      inconsistent: updated.inconsistent,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Toggle goal completed / active
// @route   PATCH /api/savings/goals/:id/toggle-status
// @access  Private
const toggleGoalStatus = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid goal ID' });
    }

    const goal = await SavingsGoal.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!goal) {
      return res.status(404).json({
        success: false,
        message: 'Savings goal not found',
      });
    }

    goal.status = goal.status === 'active' ? 'completed' : 'active';
    await goal.save();

    res.status(200).json({
      success: true,
      message: `Goal status updated to ${goal.status}`,
      goal: formatGoal(goal),
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createGoal,
  getGoals,
  getGoalById,
  updateGoal,
  deleteGoal,
  contributeToGoal,
  withdrawFromGoal,
  toggleGoalStatus,
  formatGoal,
};
