const { SavingsGoal, GOAL_CATEGORIES } = require('../models/SavingsGoal');
const { Savings } = require('../models/Savings');
const { calculateUserSavingsBalance } = require('./savingsController');

// Helper to format goal with calculated metrics
const formatGoal = (goal) => {
  const target = goal.targetAmount || 1;
  const current = goal.currentAmount || 0;
  const progress = Math.min(100, Math.round((current / target) * 1000) / 10);
  const remaining = Math.max(0, target - current);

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

    if (!name || !targetAmount) {
      return res.status(400).json({
        success: false,
        message: 'Please provide goal name and target amount',
      });
    }

    const goal = await SavingsGoal.create({
      userId: req.user._id,
      name: name.trim(),
      targetAmount: Number(targetAmount),
      currentAmount: 0,
      targetDate: targetDate ? new Date(targetDate) : null,
      description: description ? description.trim() : '',
      category: category || 'Other',
      icon: icon || 'piggy-bank',
      status: 'active',
    });

    // If initial amount was provided, create a deposit transaction tied to this goal
    if (initialAmount && Number(initialAmount) > 0) {
      const initNum = Number(initialAmount);
      await Savings.create({
        userId: req.user._id,
        amount: initNum,
        date: new Date(),
        type: 'deposit',
        note: `Initial deposit for ${goal.name}`,
        goalId: goal._id,
      });
      goal.currentAmount = initNum;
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

    if (name) goal.name = name.trim();
    if (targetAmount !== undefined) goal.targetAmount = Number(targetAmount);
    if (targetDate !== undefined) goal.targetDate = targetDate ? new Date(targetDate) : null;
    if (description !== undefined) goal.description = description.trim();
    if (category) goal.category = category;
    if (icon) goal.icon = icon;
    if (status) goal.status = status;

    // Check completion status automatically
    if (goal.currentAmount >= goal.targetAmount && goal.status === 'active') {
      goal.status = 'completed';
    }

    await goal.save();

    res.status(200).json({
      success: true,
      message: 'Goal updated successfully',
      goal: formatGoal(goal),
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete savings goal (SAFETY CRITICAL: Does NOT delete user's savings history; unlinks goalId)
// @route   DELETE /api/savings/goals/:id
// @access  Private
const deleteGoal = async (req, res, next) => {
  try {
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
    const { amount, date, note } = req.body;
    const numAmount = Number(amount);

    if (!numAmount || numAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid contribution amount',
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

    // Record savings deposit
    const record = await Savings.create({
      userId: req.user._id,
      amount: numAmount,
      date: date ? new Date(date) : new Date(),
      type: 'deposit',
      note: note ? note.trim() : `Contribution to ${goal.name}`,
      goalId: goal._id,
    });

    goal.currentAmount = (goal.currentAmount || 0) + numAmount;
    if (goal.currentAmount >= goal.targetAmount) {
      goal.status = 'completed';
    }
    await goal.save();

    const { balance } = await calculateUserSavingsBalance(req.user._id);

    res.status(200).json({
      success: true,
      message: `Successfully contributed ₹${numAmount.toLocaleString('en-IN')} to "${goal.name}"`,
      goal: formatGoal(goal),
      record,
      savingsBalance: balance,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Withdraw money from goal
// @route   POST /api/savings/goals/:id/withdraw
// @access  Private
const withdrawFromGoal = async (req, res, next) => {
  try {
    const { amount, date, note } = req.body;
    const numAmount = Number(amount);

    if (!numAmount || numAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid withdrawal amount',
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

    if (numAmount > goal.currentAmount) {
      return res.status(400).json({
        success: false,
        message: `Cannot withdraw more than current goal amount (₹${goal.currentAmount.toLocaleString('en-IN')})`,
      });
    }

    // Record savings withdrawal
    const record = await Savings.create({
      userId: req.user._id,
      amount: numAmount,
      date: date ? new Date(date) : new Date(),
      type: 'withdrawal',
      note: note ? note.trim() : `Withdrawal from ${goal.name}`,
      goalId: goal._id,
    });

    goal.currentAmount = Math.max(0, goal.currentAmount - numAmount);
    if (goal.status === 'completed' && goal.currentAmount < goal.targetAmount) {
      goal.status = 'active';
    }
    await goal.save();

    const { balance } = await calculateUserSavingsBalance(req.user._id);

    res.status(200).json({
      success: true,
      message: `Withdrew ₹${numAmount.toLocaleString('en-IN')} from "${goal.name}"`,
      goal: formatGoal(goal),
      record,
      savingsBalance: balance,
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

    goal.status = goal.status === 'completed' ? 'active' : 'completed';
    await goal.save();

    res.status(200).json({
      success: true,
      message: `Goal status marked as ${goal.status}`,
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
};
