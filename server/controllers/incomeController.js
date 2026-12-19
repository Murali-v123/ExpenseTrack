const { Income, INCOME_CATEGORIES } = require('../models/Income');
const { validateAmount, escapeRegex, isValidObjectId, parseValidDate, toPaise, fromPaise } = require('../utils/money');
const { getMonthBoundaries, getZonedDateParts } = require('../utils/dateUtils');

// @desc    Create new income
// @route   POST /api/income
// @access  Private
const createIncome = async (req, res, next) => {
  try {
    const { title, amount, category, date, notes } = req.body;

    if (!title || typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ success: false, message: 'Income title is required' });
    }

    const amountVal = validateAmount(amount);
    if (!amountVal.valid) {
      return res.status(400).json({ success: false, message: amountVal.error });
    }

    if (!category || typeof category !== 'string' || !category.trim()) {
      return res.status(400).json({ success: false, message: 'Category is required' });
    }

    const validDate = parseValidDate(date) || new Date();

    const income = await Income.create({
      userId: req.user._id,
      title: title.trim().slice(0, 100),
      amount: amountVal.amount,
      category: category.trim(),
      date: validDate,
      notes: notes && typeof notes === 'string' ? notes.trim().slice(0, 500) : '',
      isDeleted: false,
    });

    res.status(201).json({
      success: true,
      message: 'Income added successfully',
      income,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all incomes with filters (excludes soft-deleted)
// @route   GET /api/income
// @access  Private
const getIncomes = async (req, res, next) => {
  try {
    const {
      search,
      category,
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

    if (category && category !== 'All' && typeof category === 'string') {
      query.category = category.trim();
    }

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

    const [incomes, totalCount] = await Promise.all([
      Income.find(query).sort(sortOptions).skip(skip).limit(limitNum),
      Income.countDocuments(query),
    ]);

    res.status(200).json({
      success: true,
      count: incomes.length,
      totalCount,
      totalPages: Math.ceil(totalCount / limitNum),
      currentPage: pageNum,
      incomes,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single income by ID
// @route   GET /api/income/:id
// @access  Private
const getIncomeById = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid income ID' });
    }

    const income = await Income.findOne({
      _id: req.params.id,
      userId: req.user._id,
      isDeleted: { $ne: true },
    });

    if (!income) {
      return res.status(404).json({
        success: false,
        message: 'Income not found',
      });
    }

    res.status(200).json({
      success: true,
      income,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update income
// @route   PUT /api/income/:id
// @access  Private
const updateIncome = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid income ID' });
    }

    const { title, amount, category, date, notes } = req.body;

    const income = await Income.findOne({
      _id: req.params.id,
      userId: req.user._id,
      isDeleted: { $ne: true },
    });

    if (!income) {
      return res.status(404).json({
        success: false,
        message: 'Income not found or unauthorized',
      });
    }

    if (title && typeof title === 'string') income.title = title.trim().slice(0, 100);

    if (amount !== undefined) {
      const amountVal = validateAmount(amount);
      if (!amountVal.valid) {
        return res.status(400).json({ success: false, message: amountVal.error });
      }
      income.amount = amountVal.amount;
    }

    if (category && typeof category === 'string') income.category = category.trim();

    if (date) {
      const validDate = parseValidDate(date);
      if (validDate) income.date = validDate;
    }

    if (notes !== undefined) income.notes = typeof notes === 'string' ? notes.trim().slice(0, 500) : '';

    await income.save();

    res.status(200).json({
      success: true,
      message: 'Income updated successfully',
      income,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Soft-delete income (Provides Undo capability)
// @route   DELETE /api/income/:id
// @access  Private
const deleteIncome = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid income ID' });
    }

    const income = await Income.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!income) {
      return res.status(404).json({
        success: false,
        message: 'Income not found or unauthorized',
      });
    }

    income.isDeleted = true;
    income.deletedAt = new Date();
    await income.save();

    res.status(200).json({
      success: true,
      message: 'Income moved to trash. You can undo this action.',
      id: req.params.id,
      income,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Restore / Undo soft-deleted income
// @route   POST /api/income/:id/restore
// @access  Private
const restoreIncome = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid income ID' });
    }

    const income = await Income.findOne({
      _id: req.params.id,
      userId: req.user._id,
      isDeleted: true,
    });

    if (!income) {
      return res.status(404).json({
        success: false,
        message: 'Deleted income not found to restore',
      });
    }

    income.isDeleted = false;
    income.deletedAt = null;
    await income.save();

    res.status(200).json({
      success: true,
      message: 'Income restored successfully',
      income,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Permanently delete income from trash
// @route   DELETE /api/income/:id/permanent
// @access  Private
const permanentDeleteIncome = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid income ID' });
    }

    const income = await Income.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!income) {
      return res.status(404).json({
        success: false,
        message: 'Income not found to permanently remove',
      });
    }

    res.status(200).json({
      success: true,
      message: 'Income permanently removed',
      id: req.params.id,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get monthly income summary & breakdown
// @route   GET /api/income/summary
// @access  Private
const getIncomeSummary = async (req, res, next) => {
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
      isDeleted: { $ne: true },
      date: { $gte: startOfMonth, $lte: endOfMonth },
    };

    const stats = await Income.aggregate([
      { $match: matchUserMonth },
      {
        $group: {
          _id: null,
          totalIncome: { $sum: '$amount' },
          count: { $sum: 1 },
          avgIncome: { $avg: '$amount' },
          maxIncome: { $max: '$amount' },
        },
      },
    ]);

    const categoryStats = await Income.aggregate([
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

    const totalIncome = stats.length > 0 ? fromPaise(toPaise(stats[0].totalIncome)) : 0;
    const count = stats.length > 0 ? stats[0].count : 0;
    const avgIncome = stats.length > 0 ? fromPaise(toPaise(stats[0].avgIncome)) : 0;
    const maxIncome = stats.length > 0 ? fromPaise(toPaise(stats[0].maxIncome)) : 0;

    res.status(200).json({
      success: true,
      month,
      year,
      summary: {
        totalIncome,
        count,
        avgIncome,
        maxIncome,
      },
      categories: categoryStats.map((c) => ({
        category: c._id,
        amount: fromPaise(toPaise(c.total)),
        count: c.count,
        percentage: totalIncome > 0 ? Math.round((c.total / totalIncome) * 1000) / 10 : 0,
      })),
      constants: {
        categories: INCOME_CATEGORIES,
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createIncome,
  getIncomes,
  getIncomeById,
  updateIncome,
  deleteIncome,
  restoreIncome,
  permanentDeleteIncome,
  getIncomeSummary,
};
