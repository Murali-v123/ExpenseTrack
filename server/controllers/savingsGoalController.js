const mongoose = require('mongoose');
const { SavingsGoal, GOAL_CATEGORIES } = require('../models/SavingsGoal');
const { Savings } = require('../models/Savings');
const savingsService = require('../services/savingsService');
const { validateAmount, isValidObjectId, parseValidDate, toPaise, fromPaise, sumPaise } = require('../utils/money');

// Helper to format goal with calculated metrics using integer paise
const formatGoal = (goal) => {
  const targetPaise = toPaise(goal.targetAmount || 1);
  const currentPaise = toPaise(goal.currentAmount || 0);
  const progress = targetPaise > 0 ? Math.min(100, Math.round((currentPaise / targetPaise) * 1000) / 10) : 0;
  const remaining = fromPaise(Math.max(0, targetPaise - currentPaise));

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
      const { goal: updatedGoal } = await savingsService.recordDeposit(req.user._id, {
        amount: initAmount,
        date: new Date(),
        note: `Initial deposit for ${goal.name}`,
        goalId: goal._id,
      });
      return res.status(201).json({
        success: true,
        message: 'Savings goal created successfully',
        goal: formatGoal(updatedGoal || goal),
      });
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
    const { status, category } = req.query;

    const query = { userId: req.user._id };
    if (status && ['active', 'completed'].includes(status)) {
      query.status = status;
    }
    if (category) {
      query.category = category;
    }

    const goals = await SavingsGoal.find(query).sort({ status: 1, targetDate: 1, createdAt: -1 });

    const totalTargetPaise = sumPaise(goals.map((g) => g.targetAmount || 0));
    const totalSavedPaise = sumPaise(goals.map((g) => g.currentAmount || 0));
    const overallProgress = totalTargetPaise > 0 ? Math.min(100, Math.round((totalSavedPaise / totalTargetPaise) * 1000) / 10) : 0;

    res.status(200).json({
      success: true,
      count: goals.length,
      totalTargetAmount: fromPaise(totalTargetPaise),
      totalCurrentAmount: fromPaise(totalSavedPaise),
      overallProgressPercentage: overallProgress,
      goals: goals.map(formatGoal),
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single goal details with contribution history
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

// @desc    Update goal details (currentAmount can NEVER be mutated directly)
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

    // Notice: currentAmount is deliberately omitted and untouched.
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

// @desc    Delete goal (Allocated savings return safely to general savings)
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

    const goalName = goal.name;
    await savingsService.deleteGoal(req.user._id, req.params.id);

    res.status(200).json({
      success: true,
      message: `Goal "${goalName}" deleted. Its savings history was safely moved to general savings.`,
      id: req.params.id,
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ success: false, message: error.message });
    }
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

    const goalExists = await SavingsGoal.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!goalExists) {
      return res.status(404).json({
        success: false,
        message: 'Savings goal not found',
      });
    }

    const validDate = parseValidDate(date) || new Date();
    const cleanNote = note && typeof note === 'string' ? note.trim().slice(0, 200) : `Contribution to ${goalExists.name}`;

    const { savings, goal } = await savingsService.recordDeposit(req.user._id, {
      amount: amountVal.amount,
      date: validDate,
      note: cleanNote,
      goalId: req.params.id,
    });

    const summary = await savingsService.getSummary(req.user._id);

    res.status(200).json({
      success: true,
      message: `Successfully contributed ${amountVal.amount} to "${goal.name}"`,
      goal: formatGoal(goal),
      record: savings,
      savingsBalance: summary.balance,
      inconsistent: summary.inconsistent,
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ success: false, message: error.message });
    }
    next(error);
  }
};

// @desc    Withdraw money from goal
// @route   POST /api/savings/goals/:id/withdraw
// @access  Private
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

    const validDate = parseValidDate(date) || new Date();
    const cleanNote = note && typeof note === 'string' ? note.trim().slice(0, 200) : '';

    const { savings, goal } = await savingsService.recordWithdrawal(req.user._id, {
      amount: amountVal.amount,
      date: validDate,
      note: cleanNote || 'Goal withdrawal',
      goalId: req.params.id,
    });

    const summary = await savingsService.getSummary(req.user._id);

    res.status(200).json({
      success: true,
      message: `Withdrew ${amountVal.amount} from "${goal.name}"`,
      goal: formatGoal(goal),
      record: savings,
      savingsBalance: summary.balance,
      inconsistent: summary.inconsistent,
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ success: false, message: error.message });
    }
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
