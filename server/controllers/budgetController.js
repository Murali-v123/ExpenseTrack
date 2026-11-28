const { Budget } = require('../models/Budget');
const { validateAmount } = require('../utils/money');

// @desc    Get user budget for a month
// @route   GET /api/budget
// @access  Private
const getBudget = async (req, res, next) => {
  try {
    const now = new Date();
    const rawMonth = parseInt(req.query.month, 10);
    const rawYear = parseInt(req.query.year, 10);

    const month = !isNaN(rawMonth) && rawMonth >= 1 && rawMonth <= 12 ? rawMonth : now.getMonth() + 1;
    const year = !isNaN(rawYear) && rawYear >= 1900 && rawYear <= 2100 ? rawYear : now.getFullYear();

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

    const parsedMonth = parseInt(month, 10);
    const parsedYear = parseInt(year, 10);

    if (isNaN(parsedMonth) || parsedMonth < 1 || parsedMonth > 12) {
      return res.status(400).json({
        success: false,
        message: 'Invalid month (must be between 1 and 12)',
      });
    }

    if (isNaN(parsedYear) || parsedYear < 1900 || parsedYear > 2100) {
      return res.status(400).json({
        success: false,
        message: 'Invalid year (must be between 1900 and 2100)',
      });
    }

    const amountVal = validateAmount(amount, { allowZero: true });
    if (!amountVal.valid) {
      return res.status(400).json({
        success: false,
        message: amountVal.error,
      });
    }

    const budget = await Budget.findOneAndUpdate(
      {
        userId: req.user._id,
        month: parsedMonth,
        year: parsedYear,
      },
      {
        amount: amountVal.amount,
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
