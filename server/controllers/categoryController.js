const { Category } = require('../models/Category');
const { Expense, EXPENSE_CATEGORIES } = require('../models/Expense');
const { Income, INCOME_CATEGORIES } = require('../models/Income');
const { Recurring } = require('../models/Recurring');
const { isValidObjectId } = require('../utils/money');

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

    if (!name || typeof name !== 'string' || name.trim() === '') {
      return res.status(400).json({
        success: false,
        message: 'Category name is required',
      });
    }

    if (name.trim().length > 50) {
      return res.status(400).json({
        success: false,
        message: 'Category name cannot exceed 50 characters',
      });
    }

    const cleanName = name.trim();
    const cleanType = type === 'income' ? 'income' : 'expense';

    // Check if category already exists for user (case-insensitive)
    const existing = await Category.findOne({
      userId: req.user._id,
      type: cleanType,
      name: { $regex: new RegExp(`^${cleanName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
    });

    if (existing) {
      return res.status(400).json({
        success: false,
        message: `Category "${cleanName}" already exists for ${cleanType}`,
      });
    }

    const category = await Category.create({
      userId: req.user._id,
      name: cleanName,
      type: cleanType,
      icon: typeof icon === 'string' ? icon.trim() : 'tag',
      color: typeof color === 'string' ? color.trim() : '#10b981',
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

// @desc    Update custom category (renaming updates Recurring records as well - Addendum 4)
// @route   PUT /api/categories/:id
// @access  Private
const updateCategory = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid category ID' });
    }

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
    const newName = name ? name.trim() : null;

    if (newName && newName.length > 50) {
      return res.status(400).json({
        success: false,
        message: 'Category name cannot exceed 50 characters',
      });
    }

    if (newName) category.name = newName;
    if (icon) category.icon = typeof icon === 'string' ? icon.trim() : category.icon;
    if (color) category.color = typeof color === 'string' ? color.trim() : category.color;

    await category.save();

    // If name changed, update existing transactions AND recurring schedules (Addendum 4)
    if (newName && newName !== oldName) {
      if (category.type === 'expense') {
        await Promise.all([
          Expense.updateMany(
            { userId: req.user._id, category: oldName },
            { $set: { category: newName } }
          ),
          Recurring.updateMany(
            { userId: req.user._id, category: oldName },
            { $set: { category: newName } }
          ),
        ]);
      } else {
        await Income.updateMany(
          { userId: req.user._id, category: oldName },
          { $set: { category: newName } }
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

// @desc    Delete custom category (Addendum 4: deleting a category in use is refused 409 unless reassigned)
// @route   DELETE /api/categories/:id
// @access  Private
const deleteCategory = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid category ID' });
    }

    const { reassignTo } = req.body || req.query;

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

    // Check usage in active records and recurring rules
    const Model = category.type === 'expense' ? Expense : Income;
    const [usageCount, recurringCount] = await Promise.all([
      Model.countDocuments({
        userId: req.user._id,
        category: category.name,
        isDeleted: { $ne: true },
      }),
      category.type === 'expense'
        ? Recurring.countDocuments({ userId: req.user._id, category: category.name })
        : 0,
    ]);

    const totalUsage = usageCount + recurringCount;

    if (totalUsage > 0) {
      // If reassignment target category provided, migrate them
      if (reassignTo && typeof reassignTo === 'string' && reassignTo.trim()) {
        const cleanReassign = reassignTo.trim();
        await Promise.all([
          Model.updateMany(
            { userId: req.user._id, category: category.name },
            { $set: { category: cleanReassign } }
          ),
          category.type === 'expense'
            ? Recurring.updateMany(
                { userId: req.user._id, category: category.name },
                { $set: { category: cleanReassign } }
              )
            : Promise.resolve(),
        ]);
      } else {
        // Refused with 409 per Addendum 4
        return res.status(409).json({
          success: false,
          inUse: true,
          usageCount: totalUsage,
          message: `Category "${category.name}" is actively used by ${totalUsage} record(s). Deletion refused unless reassigned to another category.`,
        });
      }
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
