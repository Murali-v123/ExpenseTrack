const { Expense, EXPENSE_CATEGORIES, PAYMENT_METHODS } = require('../models/Expense');
const { Budget } = require('../models/Budget');
const { validateAmount, escapeRegex, isValidObjectId, parseValidDate, toPaise, fromPaise } = require('../utils/money');
const { getMonthBoundaries, getZonedDateParts } = require('../utils/dateUtils');

// @desc    Create new expense
// @route   POST /api/expenses
// @access  Private
const createExpense = async (req, res, next) => {
  try {
    const { title, amount, category, date, paymentMethod, notes, recurringId } = req.body;

    if (!title || typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ success: false, message: 'Expense title is required' });
    }

    const amountVal = validateAmount(amount);
    if (!amountVal.valid) {
      return res.status(400).json({ success: false, message: amountVal.error });
    }

    if (!category || typeof category !== 'string' || !category.trim()) {
      return res.status(400).json({ success: false, message: 'Category is required' });
    }

    if (!paymentMethod || typeof paymentMethod !== 'string' || !paymentMethod.trim()) {
      return res.status(400).json({ success: false, message: 'Payment method is required' });
    }

    if (recurringId && !isValidObjectId(recurringId)) {
      return res.status(400).json({ success: false, message: 'Invalid recurring ID format' });
    }

    const validDate = parseValidDate(date) || new Date();

    const expense = await Expense.create({
      userId: req.user._id,
      title: title.trim().slice(0, 100),
      amount: amountVal.amount,
      category: category.trim(),
      date: validDate,
      paymentMethod: paymentMethod.trim(),
      notes: notes && typeof notes === 'string' ? notes.trim().slice(0, 500) : '',
      recurringId: recurringId || null,
      isDeleted: false,
    });

    res.status(201).json({
      success: true,
      message: 'Expense added successfully',
      expense,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all active expenses with search, filter, sort & pagination
// @route   GET /api/expenses
// @access  Private
const getExpenses = async (req, res, next) => {
  try {
    const {
      search,
      category,
      paymentMethod,
      startDate,
      endDate,
      month,
      year,
      sortBy = 'date',
      order = 'desc',
      page = 1,
      limit = 50,
      includeDeleted = false,
    } = req.query;

    const query = {
      userId: req.user._id,
    };

    if (includeDeleted !== 'true') {
      query.isDeleted = { $ne: true };
    }

    // Search filter with regex escaping (Phase 2.4)
    if (search && typeof search === 'string' && search.trim() !== '') {
      const sanitized = escapeRegex(search.trim().slice(0, 100));
      query.$or = [
        { title: { $regex: sanitized, $options: 'i' } },
        { notes: { $regex: sanitized, $options: 'i' } },
      ];
    }

    // Category filter
    if (category && category !== 'All' && typeof category === 'string') {
      query.category = category.trim();
    }

    // Payment method filter
    if (paymentMethod && paymentMethod !== 'All' && typeof paymentMethod === 'string') {
      query.paymentMethod = paymentMethod.trim();
    }

    // Date range filter
    const validStartDate = parseValidDate(startDate);
    const validEndDate = parseValidDate(endDate);

    if (validStartDate || validEndDate) {
      query.date = {};
      if (validStartDate) query.date.$gte = validStartDate;
      if (validEndDate) {
        const end = new Date(validEndDate);
        end.setHours(23, 59, 59, 999);
        query.date.$lte = end;
      }
    } else if (month && year) {
      const m = parseInt(month, 10);
      const y = parseInt(year, 10);
      if (m >= 1 && m <= 12 && y >= 1900 && y <= 2100) {
        const userTimezone = req.user?.timezone || 'Asia/Kolkata';
        const { startOfMonth, endOfMonth } = getMonthBoundaries(y, m, userTimezone);
        query.date = { $gte: startOfMonth, $lte: endOfMonth };
      }
    }

    // Sorting
    const sortOrder = order === 'asc' ? 1 : -1;
    const sortOptions = {};
    if (sortBy === 'amount') {
      sortOptions.amount = sortOrder;
    } else if (sortBy === 'title') {
      sortOptions.title = sortOrder;
    } else {
      sortOptions.date = sortOrder;
    }
    sortOptions._id = -1;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));
    const skip = (pageNum - 1) * limitNum;

    const [expenses, totalCount] = await Promise.all([
      Expense.find(query).sort(sortOptions).skip(skip).limit(limitNum),
      Expense.countDocuments(query),
    ]);

    res.status(200).json({
      success: true,
      count: expenses.length,
      totalCount,
      totalPages: Math.ceil(totalCount / limitNum),
      currentPage: pageNum,
      expenses,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single expense by ID
// @route   GET /api/expenses/:id
// @access  Private
const getExpenseById = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid expense ID' });
    }

    const expense = await Expense.findOne({
      _id: req.params.id,
      userId: req.user._id,
      isDeleted: { $ne: true },
    });

    if (!expense) {
      return res.status(404).json({
        success: false,
        message: 'Expense not found',
      });
    }

    res.status(200).json({
      success: true,
      expense,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update expense
// @route   PUT /api/expenses/:id
// @access  Private
const updateExpense = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid expense ID' });
    }

    const { title, amount, category, date, paymentMethod, notes } = req.body;

    const expense = await Expense.findOne({
      _id: req.params.id,
      userId: req.user._id,
      isDeleted: { $ne: true },
    });

    if (!expense) {
      return res.status(404).json({
        success: false,
        message: 'Expense not found or unauthorized',
      });
    }

    if (title && typeof title === 'string') expense.title = title.trim().slice(0, 100);

    if (amount !== undefined) {
      const amountVal = validateAmount(amount);
      if (!amountVal.valid) {
        return res.status(400).json({ success: false, message: amountVal.error });
      }
      expense.amount = amountVal.amount;
    }

    if (category && typeof category === 'string') expense.category = category.trim();

    if (date) {
      const validDate = parseValidDate(date);
      if (validDate) expense.date = validDate;
    }

    if (paymentMethod && typeof paymentMethod === 'string') expense.paymentMethod = paymentMethod.trim();
    if (notes !== undefined) expense.notes = typeof notes === 'string' ? notes.trim().slice(0, 500) : '';

    await expense.save();

    res.status(200).json({
      success: true,
      message: 'Expense updated successfully',
      expense,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Soft-delete expense (Provides Undo capability)
// @route   DELETE /api/expenses/:id
// @access  Private
const deleteExpense = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid expense ID' });
    }

    const expense = await Expense.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!expense) {
      return res.status(404).json({
        success: false,
        message: 'Expense not found or unauthorized',
      });
    }

    expense.isDeleted = true;
    expense.deletedAt = new Date();
    await expense.save();

    res.status(200).json({
      success: true,
      message: 'Expense moved to trash. You can undo this action.',
      id: req.params.id,
      expense,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Restore / Undo soft-deleted expense
// @route   POST /api/expenses/:id/restore
// @access  Private
const restoreExpense = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid expense ID' });
    }

    const expense = await Expense.findOne({
      _id: req.params.id,
      userId: req.user._id,
      isDeleted: true,
    });

    if (!expense) {
      return res.status(404).json({
        success: false,
        message: 'Deleted expense not found to restore',
      });
    }

    expense.isDeleted = false;
    expense.deletedAt = null;
    await expense.save();

    res.status(200).json({
      success: true,
      message: 'Expense restored successfully',
      expense,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Permanently delete expense from trash
// @route   DELETE /api/expenses/:id/permanent
// @access  Private
const permanentDeleteExpense = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid expense ID' });
    }

    const expense = await Expense.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!expense) {
      return res.status(404).json({
        success: false,
        message: 'Expense not found to permanently remove',
      });
    }

    res.status(200).json({
      success: true,
      message: 'Expense permanently removed',
      id: req.params.id,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get expense summary, budget tracking & category breakdown (excludes soft-deleted)
// @route   GET /api/expenses/summary
// @access  Private
const getExpenseSummary = async (req, res, next) => {
  try {
    const userTimezone = req.user?.timezone || 'Asia/Kolkata';
    const zonedNow = getZonedDateParts(new Date(), userTimezone);
    const rawMonth = parseInt(req.query.month, 10);
    const rawYear = parseInt(req.query.year, 10);

    const month = !isNaN(rawMonth) && rawMonth >= 1 && rawMonth <= 12 ? rawMonth : zonedNow.month;
    const year = !isNaN(rawYear) && rawYear >= 1900 && rawYear <= 2100 ? rawYear : zonedNow.year;

    const { startOfMonth, endOfMonth } = getMonthBoundaries(year, month, userTimezone);

    const matchUserMonth = {
      userId: req.user._id,
      isDeleted: { $ne: true }, // Exclude soft-deleted
      date: { $gte: startOfMonth, $lte: endOfMonth },
    };

    // Aggregate monthly metrics
    const stats = await Expense.aggregate([
      { $match: matchUserMonth },
      {
        $group: {
          _id: null,
          totalSpent: { $sum: '$amount' },
          count: { $sum: 1 },
          avgExpense: { $avg: '$amount' },
          maxExpense: { $max: '$amount' },
        },
      },
    ]);

    // Aggregate category-wise breakdown for month
    const categoryStats = await Expense.aggregate([
      { $match: matchUserMonth },
      {
        $group: {
          _id: '$category',
          total: { $sum: '$amount' },
          count: { $sum: 1 },
        },
      },
      { $sort: { total: -1 } },
    ]);

    // Fetch budget for this month
    const budgetDoc = await Budget.findOne({
      userId: req.user._id,
      month,
      year,
    });

    const totalSpentPaise = stats.length > 0 ? toPaise(stats[0].totalSpent) : 0;
    const totalSpent = fromPaise(totalSpentPaise);
    const count = stats.length > 0 ? stats[0].count : 0;
    const avgExpense = stats.length > 0 ? fromPaise(toPaise(stats[0].avgExpense)) : 0;
    const maxExpense = stats.length > 0 ? fromPaise(toPaise(stats[0].maxExpense)) : 0;
    const budgetAmountPaise = budgetDoc ? toPaise(budgetDoc.amount) : 0;
    const budgetAmount = fromPaise(budgetAmountPaise);
    // Preserve signed remainingBudget (negative indicates overspend deficit)
    const remainingBudget = fromPaise(budgetAmountPaise - totalSpentPaise);
    const budgetUsagePercent = budgetAmountPaise > 0 ? (totalSpentPaise / budgetAmountPaise) * 100 : 0;

    res.status(200).json({
      success: true,
      month,
      year,
      summary: {
        totalSpent,
        count,
        avgExpense,
        maxExpense,
        budget: budgetAmount,
        remainingBudget,
        budgetUsagePercent: Math.round(budgetUsagePercent * 10) / 10,
        isNearBudget: budgetAmount > 0 && budgetUsagePercent >= 80 && budgetUsagePercent < 100,
        isOverBudget: budgetAmount > 0 && totalSpentPaise > budgetAmountPaise,
      },
      categories: categoryStats.map((c) => ({
        category: c._id,
        amount: Math.round(c.total * 100) / 100,
        count: c.count,
        percentage: totalSpent > 0 ? Math.round((c.total / totalSpent) * 1000) / 10 : 0,
      })),
      constants: {
        categories: EXPENSE_CATEGORIES,
        paymentMethods: PAYMENT_METHODS,
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createExpense,
  getExpenses,
  getExpenseById,
  updateExpense,
  deleteExpense,
  restoreExpense,
  permanentDeleteExpense,
  getExpenseSummary,
};
