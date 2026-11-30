const { Recurring } = require('../models/Recurring');
const { Expense } = require('../models/Expense');
const { validateAmount, isValidObjectId, parseValidDate } = require('../utils/money');

// Helper to compute next due date based on frequency and anchorDay (standardized in Phase 5)
const calculateNextDueDate = (fromDate, frequency, anchorDay = null) => {
  const next = new Date(fromDate);
  switch (frequency) {
    case 'daily':
      next.setDate(next.getDate() + 1);
      break;
    case 'weekly':
      next.setDate(next.getDate() + 7);
      break;
    case 'monthly': {
      const currentMonth = next.getMonth();
      const currentYear = next.getFullYear();
      const targetMonth = currentMonth + 1;
      const intendedDay = anchorDay || next.getDate();

      // Days in target month
      const daysInTarget = new Date(currentYear, targetMonth + 1, 0).getDate();
      const actualDay = Math.min(intendedDay, daysInTarget);

      next.setFullYear(currentYear, targetMonth, actualDay);
      break;
    }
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
    const { title, amount, category, frequency, startDate, paymentMethod, notes, isAutoPaid } = req.body;

    if (!title || typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ success: false, message: 'Schedule title is required' });
    }

    const amountVal = validateAmount(amount);
    if (!amountVal.valid) {
      return res.status(400).json({ success: false, message: amountVal.error });
    }

    if (!category || typeof category !== 'string' || !category.trim()) {
      return res.status(400).json({ success: false, message: 'Category is required' });
    }

    const validFreqs = ['daily', 'weekly', 'monthly', 'yearly'];
    const cleanFreq = frequency && validFreqs.includes(frequency.toLowerCase()) ? frequency.toLowerCase() : 'monthly';

    const validStartDate = parseValidDate(startDate) || new Date();
    const anchorDay = validStartDate.getDate();
    const nextDue = calculateNextDueDate(validStartDate, cleanFreq, anchorDay);

    const recurring = await Recurring.create({
      userId: req.user._id,
      title: title.trim(),
      amount: amountVal.amount,
      category: category.trim(),
      frequency: cleanFreq,
      startDate: validStartDate,
      nextDueDate: nextDue,
      anchorDay,
      paymentMethod: paymentMethod ? paymentMethod.trim() : 'UPI',
      notes: notes ? notes.trim() : '',
      status: 'active',
      isAutoPaid: Boolean(isAutoPaid),
    });

    res.status(201).json({
      success: true,
      message: 'Recurring schedule created successfully',
      recurring,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all recurring schedules for user
// @route   GET /api/recurring
// @access  Private
const getRecurring = async (req, res, next) => {
  try {
    const schedules = await Recurring.find({ userId: req.user._id }).sort({ nextDueDate: 1 });

    const activeCount = schedules.filter((s) => s.status === 'active').length;
    const monthlyCommitment = schedules
      .filter((s) => s.status === 'active')
      .reduce((sum, s) => {
        if (s.frequency === 'daily') return sum + s.amount * 30;
        if (s.frequency === 'weekly') return sum + s.amount * 4;
        if (s.frequency === 'monthly') return sum + s.amount;
        if (s.frequency === 'yearly') return sum + Math.round((s.amount / 12) * 100) / 100;
        return sum + s.amount;
      }, 0);

    res.status(200).json({
      success: true,
      count: schedules.length,
      activeCount,
      monthlyCommitment: Math.round(monthlyCommitment * 100) / 100,
      schedules,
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
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid recurring schedule ID' });
    }

    const { title, amount, category, frequency, nextDueDate, paymentMethod, notes, status, isAutoPaid } = req.body;

    const recurring = await Recurring.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!recurring) {
      return res.status(404).json({ success: false, message: 'Recurring schedule not found' });
    }

    if (title && typeof title === 'string') recurring.title = title.trim();

    if (amount !== undefined) {
      const amountVal = validateAmount(amount);
      if (!amountVal.valid) {
        return res.status(400).json({ success: false, message: amountVal.error });
      }
      recurring.amount = amountVal.amount;
    }

    if (category && typeof category === 'string') recurring.category = category.trim();

    const validFreqs = ['daily', 'weekly', 'monthly', 'yearly'];
    if (frequency && validFreqs.includes(frequency.toLowerCase())) {
      recurring.frequency = frequency.toLowerCase();
    }

    if (nextDueDate) {
      const validNextDue = parseValidDate(nextDueDate);
      if (validNextDue) {
        recurring.nextDueDate = validNextDue;
        recurring.anchorDay = validNextDue.getDate();
      }
    }

    if (paymentMethod && typeof paymentMethod === 'string') recurring.paymentMethod = paymentMethod.trim();
    if (notes !== undefined) recurring.notes = typeof notes === 'string' ? notes.trim() : '';
    if (status && ['active', 'paused'].includes(status)) recurring.status = status;
    if (isAutoPaid !== undefined) recurring.isAutoPaid = Boolean(isAutoPaid);

    await recurring.save();

    res.status(200).json({
      success: true,
      message: 'Recurring schedule updated successfully',
      recurring,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Toggle recurring schedule status (active <-> paused)
// @route   PATCH /api/recurring/:id/toggle
// @access  Private
const toggleRecurringStatus = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid recurring schedule ID' });
    }

    const recurring = await Recurring.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!recurring) {
      return res.status(404).json({ success: false, message: 'Recurring schedule not found' });
    }

    recurring.status = recurring.status === 'active' ? 'paused' : 'active';
    await recurring.save();

    res.status(200).json({
      success: true,
      message: `Schedule status changed to ${recurring.status}`,
      status: recurring.status,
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
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid recurring schedule ID' });
    }

    const recurring = await Recurring.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!recurring) {
      return res.status(404).json({ success: false, message: 'Recurring schedule not found' });
    }

    res.status(200).json({
      success: true,
      message: `Recurring schedule "${recurring.title}" deleted`,
      id: req.params.id,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Record recurring schedule payment manually
// @route   POST /api/recurring/:id/record
// @access  Private
// Addendum 4: Paused recurring schedules cannot record payments. No hard-coded rupee symbol.
const recordRecurringPayment = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid recurring schedule ID' });
    }

    const recurring = await Recurring.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!recurring) {
      return res.status(404).json({ success: false, message: 'Recurring schedule not found' });
    }

    // Addendum 4 check: paused recurring schedules cannot record payments
    if (recurring.status === 'paused' || recurring.isActive === false) {
      return res.status(400).json({
        success: false,
        message: 'Cannot record payment for a paused recurring schedule. Please activate it first.',
      });
    }

    const validPaymentDate = parseValidDate(req.body && req.body.date) || new Date();

    // Duplicate check: within same calendar day
    const startOfDay = new Date(validPaymentDate);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(validPaymentDate);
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
        message: `A payment for "${recurring.title}" was already recorded for this date (${validPaymentDate.toDateString()}). Duplicate prevented.`,
        existingExpense,
      });
    }

    const expense = await Expense.create({
      userId: req.user._id,
      title: recurring.title,
      amount: recurring.amount,
      category: recurring.category,
      paymentMethod: recurring.paymentMethod,
      date: validPaymentDate,
      notes: `Recurring payment (${recurring.frequency})` + (recurring.notes ? ` - ${recurring.notes}` : ''),
      recurringId: recurring._id,
      recurringCycleDay: validPaymentDate.toISOString().split('T')[0],
    });

    // Advance next due date safely with anchor day preservation
    recurring.lastProcessedDate = validPaymentDate;
    recurring.nextDueDate = calculateNextDueDate(recurring.nextDueDate, recurring.frequency, recurring.anchorDay);
    await recurring.save();

    // Server messages must not hard-code the rupee symbol (Addendum 4)
    res.status(201).json({
      success: true,
      message: `Payment of ${recurring.amount} for "${recurring.title}" recorded successfully. Next due: ${recurring.nextDueDate.toDateString()}`,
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
  calculateNextDueDate,
};
