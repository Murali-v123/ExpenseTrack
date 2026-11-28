const { Recurring } = require('../models/Recurring');
const { Expense } = require('../models/Expense');

// Helper to compute next due date based on frequency
const calculateNextDueDate = (currentDueDate, frequency) => {
  const next = new Date(currentDueDate);
  switch (frequency) {
    case 'daily':
      next.setDate(next.getDate() + 1);
      break;
    case 'weekly':
      next.setDate(next.getDate() + 7);
      break;
    case 'monthly':
      next.setMonth(next.getMonth() + 1);
      break;
    case 'yearly':
      next.setFullYear(next.getFullYear() + 1);
      break;
    default:
      next.setMonth(next.getMonth() + 1);
  }
  return next;
};

// @desc    Create new recurring schedule
// @route   POST /api/recurring
// @access  Private
const createRecurring = async (req, res, next) => {
  try {
    const { title, amount, category, paymentMethod, frequency, startDate, notes } = req.body;

    if (!title || !amount || !category) {
      return res.status(400).json({
        success: false,
        message: 'Please provide title, amount, and category',
      });
    }

    const start = startDate ? new Date(startDate) : new Date();

    const recurring = await Recurring.create({
      userId: req.user._id,
      title: title.trim(),
      amount: Number(amount),
      category: category.trim(),
      paymentMethod: paymentMethod || 'UPI',
      frequency: frequency || 'monthly',
      startDate: start,
      nextDueDate: start,
      status: 'active',
      notes: notes ? notes.trim() : '',
    });

    res.status(201).json({
      success: true,
      message: 'Recurring payment schedule created',
      recurring,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all recurring schedules with upcoming payment indicators
// @route   GET /api/recurring
// @access  Private
const getRecurring = async (req, res, next) => {
  try {
    const schedules = await Recurring.find({ userId: req.user._id }).sort({ nextDueDate: 1 });

    const now = new Date();
    // Enhance with flags: isDueSoon (within 7 days), isOverdue
    const enhanced = schedules.map((s) => {
      const obj = s.toObject();
      const diffDays = Math.ceil((new Date(s.nextDueDate) - now) / (1000 * 60 * 60 * 24));
      obj.daysUntilDue = diffDays;
      obj.isDue = diffDays <= 0;
      obj.isDueSoon = diffDays > 0 && diffDays <= 7;
      return obj;
    });

    res.status(200).json({
      success: true,
      count: enhanced.length,
      recurring: enhanced,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update recurring schedule
// @route   PUT /api/recurring/:id
// @access  Private
const updateRecurring = async (req, res, next) => {
  try {
    const { title, amount, category, paymentMethod, frequency, nextDueDate, status, notes } = req.body;

    const recurring = await Recurring.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!recurring) {
      return res.status(404).json({
        success: false,
        message: 'Recurring schedule not found',
      });
    }

    if (title) recurring.title = title.trim();
    if (amount !== undefined) recurring.amount = Number(amount);
    if (category) recurring.category = category.trim();
    if (paymentMethod) recurring.paymentMethod = paymentMethod.trim();
    if (frequency) recurring.frequency = frequency;
    if (nextDueDate) recurring.nextDueDate = new Date(nextDueDate);
    if (status) recurring.status = status;
    if (notes !== undefined) recurring.notes = notes.trim();

    await recurring.save();

    res.status(200).json({
      success: true,
      message: 'Recurring schedule updated',
      recurring,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Toggle pause / resume recurring schedule
// @route   PATCH /api/recurring/:id/toggle
// @access  Private
const toggleRecurringStatus = async (req, res, next) => {
  try {
    const recurring = await Recurring.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!recurring) {
      return res.status(404).json({
        success: false,
        message: 'Recurring schedule not found',
      });
    }

    recurring.status = recurring.status === 'active' ? 'paused' : 'active';
    await recurring.save();

    res.status(200).json({
      success: true,
      message: `Recurring schedule marked as ${recurring.status}`,
      recurring,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete recurring schedule
// @route   DELETE /api/recurring/:id
// @access  Private
const deleteRecurring = async (req, res, next) => {
  try {
    const recurring = await Recurring.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!recurring) {
      return res.status(404).json({
        success: false,
        message: 'Recurring schedule not found',
      });
    }

    res.status(200).json({
      success: true,
      message: 'Recurring schedule deleted',
      id: req.params.id,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Record transaction from recurring schedule (WITH DUPLICATE PREVENTION)
// @route   POST /api/recurring/:id/record
// @access  Private
const recordRecurringPayment = async (req, res, next) => {
  try {
    const recurring = await Recurring.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!recurring) {
      return res.status(404).json({
        success: false,
        message: 'Recurring schedule not found',
      });
    }

    const { date = new Date() } = req.body;
    const paymentDate = new Date(date);

    // Duplicate prevention check:
    // Check if an expense with this recurringId was already recorded on the same date (within 24 hours)
    const startOfDay = new Date(paymentDate);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(paymentDate);
    endOfDay.setHours(23, 59, 59, 999);

    const existingExpense = await Expense.findOne({
      userId: req.user._id,
      recurringId: recurring._id,
      isDeleted: { $ne: true },
      date: { $gte: startOfDay, $lte: endOfDay },
    });

    if (existingExpense) {
      return res.status(400).json({
        success: false,
        message: `A payment for "${recurring.title}" was already recorded for this date (${paymentDate.toDateString()}). Duplicate prevented.`,
        existingExpense,
      });
    }

    // Create the actual expense record
    const expense = await Expense.create({
      userId: req.user._id,
      title: recurring.title,
      amount: recurring.amount,
      category: recurring.category,
      paymentMethod: recurring.paymentMethod,
      date: paymentDate,
      notes: `Recurring payment (${recurring.frequency})` + (recurring.notes ? ` - ${recurring.notes}` : ''),
      recurringId: recurring._id,
    });

    // Advance next due date safely
    recurring.lastProcessedDate = paymentDate;
    recurring.nextDueDate = calculateNextDueDate(recurring.nextDueDate, recurring.frequency);
    await recurring.save();

    res.status(201).json({
      success: true,
      message: `Payment of ₹${recurring.amount} for "${recurring.title}" recorded successfully. Next due: ${recurring.nextDueDate.toDateString()}`,
      expense,
      recurring,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createRecurring,
  getRecurring,
  updateRecurring,
  toggleRecurringStatus,
  deleteRecurring,
  recordRecurringPayment,
};
