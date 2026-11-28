const { Income, INCOME_CATEGORIES } = require('../models/Income');

// @desc    Create new income
// @route   POST /api/income
// @access  Private
const createIncome = async (req, res, next) => {
  try {
    const { title, amount, category, date, notes } = req.body;

    if (!title || !amount || !category) {
      return res.status(400).json({
        success: false,
        message: 'Please provide title, amount, and category',
      });
    }

    const income = await Income.create({
      userId: req.user._id,
      title: title.trim(),
      amount: Number(amount),
      category: category.trim(),
      date: date ? new Date(date) : new Date(),
      notes: notes ? notes.trim() : '',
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

    if (search && search.trim() !== '') {
      query.$or = [
        { title: { $regex: search.trim(), $options: 'i' } },
        { notes: { $regex: search.trim(), $options: 'i' } },
      ];
    }

    if (category && category !== 'All') {
      query.category = category;
    }

    if (startDate || endDate) {
      query.date = {};
      if (startDate) query.date.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.date.$lte = end;
      }
    } else if (month && year) {
      const m = parseInt(month, 10);
      const y = parseInt(year, 10);
      const startOfMonth = new Date(y, m - 1, 1);
      const endOfMonth = new Date(y, m, 0, 23, 59, 59, 999);
      query.date = { $gte: startOfMonth, $lte: endOfMonth };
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

// @desc    Update income
// @route   PUT /api/income/:id
// @access  Private
const updateIncome = async (req, res, next) => {
  try {
    const { title, amount, category, date, notes } = req.body;

    const income = await Income.findOne({
      _id: req.params.id,
      userId: req.user._id,
      isDeleted: { $ne: true },
    });

    if (!income) {
      return res.status(404).json({
        success: false,
        message: 'Income record not found or unauthorized',
      });
    }

    if (title) income.title = title.trim();
    if (amount !== undefined) income.amount = Number(amount);
    if (category) income.category = category.trim();
    if (date) income.date = new Date(date);
    if (notes !== undefined) income.notes = notes.trim();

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

// @desc    Soft-delete income (provides undo)
// @route   DELETE /api/income/:id
// @access  Private
const deleteIncome = async (req, res, next) => {
  try {
    const income = await Income.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!income) {
      return res.status(404).json({
        success: false,
        message: 'Income record not found or unauthorized',
      });
    }

    income.isDeleted = true;
    income.deletedAt = new Date();
    await income.save();

    res.status(200).json({
      success: true,
      message: 'Income record moved to trash. You can undo this action.',
      id: req.params.id,
      income,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Restore soft-deleted income
// @route   POST /api/income/:id/restore
// @access  Private
const restoreIncome = async (req, res, next) => {
  try {
    const income = await Income.findOne({
      _id: req.params.id,
      userId: req.user._id,
      isDeleted: true,
    });

    if (!income) {
      return res.status(404).json({
        success: false,
        message: 'Deleted income record not found to restore',
      });
    }

    income.isDeleted = false;
    income.deletedAt = null;
    await income.save();

    res.status(200).json({
      success: true,
      message: 'Income record restored successfully',
      income,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Permanently delete income
// @route   DELETE /api/income/:id/permanent
// @access  Private
const permanentDeleteIncome = async (req, res, next) => {
  try {
    const income = await Income.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!income) {
      return res.status(404).json({
        success: false,
        message: 'Income record not found to delete',
      });
    }

    res.status(200).json({
      success: true,
      message: 'Income record permanently removed',
      id: req.params.id,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get income summary
// @route   GET /api/income/summary
// @access  Private
const getIncomeSummary = async (req, res, next) => {
  try {
    const now = new Date();
    const month = parseInt(req.query.month, 10) || now.getMonth() + 1;
    const year = parseInt(req.query.year, 10) || now.getFullYear();

    const startOfMonth = new Date(year, month - 1, 1);
    const endOfMonth = new Date(year, month, 0, 23, 59, 59, 999);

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

    const totalIncome = stats.length > 0 ? stats[0].totalIncome : 0;
    const count = stats.length > 0 ? stats[0].count : 0;

    res.status(200).json({
      success: true,
      month,
      year,
      summary: {
        totalIncome,
        count,
        avgIncome: stats.length > 0 ? Math.round(stats[0].avgIncome * 100) / 100 : 0,
      },
      categories: categoryStats.map((c) => ({
        category: c._id,
        amount: c.total,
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
  updateIncome,
  deleteIncome,
  restoreIncome,
  permanentDeleteIncome,
  getIncomeSummary,
};
