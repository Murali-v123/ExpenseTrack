const { Category } = require('../models/Category');
const { Expense, EXPENSE_CATEGORIES } = require('../models/Expense');
const { Income, INCOME_CATEGORIES } = require('../models/Income');

// @desc    Get all categories (predefined + user custom)
// @route   GET /api/categories
// @access  Private
const getCategories = async (req, res, next) => {
  try {
    const customCategories = await Category.find({ userId: req.user._id }).sort({ name: 1 });

    const customExpense = customCategories.filter((c) => c.type === 'expense');
    const customIncome = customCategories.filter((c) => c.type === 'income');

    // Combine predefined with custom
    const expenseCategories = Array.from(
      new Set([...EXPENSE_CATEGORIES, ...customExpense.map((c) => c.name)])
    );

    const incomeCategories = Array.from(
      new Set([...INCOME_CATEGORIES, ...customIncome.map((c) => c.name)])
    );

    res.status(200).json({
      success: true,
      customCategories,
      expenseCategories,
      incomeCategories,
      predefined: {
        expense: EXPENSE_CATEGORIES,
        income: INCOME_CATEGORIES,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create a new custom category
// @route   POST /api/categories
// @access  Private
const createCategory = async (req, res, next) => {
  try {
    const { name, type = 'expense', icon = 'tag', color = '#10b981' } = req.body;

    if (!name || name.trim() === '') {
      return res.status(400).json({
        success: false,
        message: 'Category name is required',
      });
    }

    const cleanName = name.trim();

    // Check if category already exists for user
    const existing = await Category.findOne({
      userId: req.user._id,
      type,
      name: { $regex: new RegExp(`^${cleanName}$`, 'i') },
    });

    if (existing) {
      return res.status(400).json({
        success: false,
        message: `Category "${cleanName}" already exists for ${type}`,
      });
    }

    const category = await Category.create({
      userId: req.user._id,
      name: cleanName,
      type,
      icon,
      color,
    });

    res.status(201).json({
      success: true,
      message: 'Custom category created successfully',
      category,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update custom category
// @route   PUT /api/categories/:id
// @access  Private
const updateCategory = async (req, res, next) => {
  try {
    const { name, icon, color } = req.body;

    const category = await Category.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!category) {
      return res.status(404).json({
        success: false,
        message: 'Category not found',
      });
    }

    const oldName = category.name;
    if (name) category.name = name.trim();
    if (icon) category.icon = icon;
    if (color) category.color = color;

    await category.save();

    // If name changed, optionally update existing transactions
    if (name && name.trim() !== oldName) {
      if (category.type === 'expense') {
        await Expense.updateMany(
          { userId: req.user._id, category: oldName },
          { $set: { category: name.trim() } }
        );
      } else {
        await Income.updateMany(
          { userId: req.user._id, category: oldName },
          { $set: { category: name.trim() } }
        );
      }
    }

    res.status(200).json({
      success: true,
      message: 'Category updated successfully',
      category,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete custom category (With active usage warning)
// @route   DELETE /api/categories/:id
// @access  Private
const deleteCategory = async (req, res, next) => {
  try {
    const { force = false } = req.query;

    const category = await Category.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!category) {
      return res.status(404).json({
        success: false,
        message: 'Category not found',
      });
    }

    // Check usage in actual records
    const Model = category.type === 'expense' ? Expense : Income;
    const usageCount = await Model.countDocuments({
      userId: req.user._id,
      category: category.name,
      isDeleted: { $ne: true },
    });

    if (usageCount > 0 && force !== 'true') {
      return res.status(409).json({
        success: false,
        requiresConfirmation: true,
        usageCount,
        message: `Category "${category.name}" is actively used by ${usageCount} ${category.type} record(s). Please confirm deletion.`,
      });
    }

    await Category.deleteOne({ _id: category._id });

    res.status(200).json({
      success: true,
      message: `Category "${category.name}" deleted successfully`,
      id: req.params.id,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getCategories,
  createCategory,
  updateCategory,
  deleteCategory,
};
