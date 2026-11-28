const { Budget } = require('../models/Budget');

// @desc    Get user budget for a month
// @route   GET /api/budget
// @access  Private
const getBudget = async (req, res, next) => {
  try {
    const now = new Date();
    const month = parseInt(req.query.month, 10) || now.getMonth() + 1;
    const year = parseInt(req.query.year, 10) || now.getFullYear();

    const budget = await Budget.findOne({
      userId: req.user._id,
      month,
      year,
    });

    res.status(200).json({
      success: true,
      month,
      year,
      budget: budget ? budget.amount : 0,
      budgetDoc: budget || null,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create or update monthly budget
// @route   POST /api/budget
// @access  Private
const setBudget = async (req, res, next) => {
  try {
    const now = new Date();
    const { month = now.getMonth() + 1, year = now.getFullYear(), amount } = req.body;

    if (amount === undefined || Number(amount) < 0) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid non-negative budget amount',
      });
    }

    const budget = await Budget.findOneAndUpdate(
      {
        userId: req.user._id,
        month: parseInt(month, 10),
        year: parseInt(year, 10),
      },
      {
        amount: Number(amount),
      },
      {
        new: true,
        upsert: true,
        runValidators: true,
      }
    );

    res.status(200).json({
      success: true,
      message: 'Monthly budget updated successfully',
      budget: budget.amount,
      budgetDoc: budget,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getBudget,
  setBudget,
};
