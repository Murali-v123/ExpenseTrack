const { Recurring } = require('../models/Recurring');
const { Expense } = require('../models/Expense');
const { validateAmount, isValidObjectId, parseValidDate, toPaise, fromPaise } = require('../utils/money');
const { calculateNextRecurringDate, getZonedDateString, getZonedDateParts } = require('../utils/dateUtils');

// Timezone-aware next due date helper delegating to centralized dateUtils
const calculateNextDueDate = (fromDate, frequency, anchorDay = null, timezone = 'Asia/Kolkata') => {
  return calculateNextRecurringDate(fromDate, frequency, anchorDay, timezone);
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

    const userTimezone = req.user?.timezone || 'Asia/Kolkata';
    const validStartDate = parseValidDate(startDate) || new Date();
    const anchorDay = getZonedDateParts(validStartDate, userTimezone).day;
    const nextDue = calculateNextDueDate(validStartDate, cleanFreq, anchorDay, userTimezone);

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
    if (error && error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: `A payment for "${req.body?.title || 'this schedule'}" was already recorded for this cycle. Duplicate prevented.`,
      });
    }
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
    const monthlyCommitmentPaise = schedules
      .filter((s) => s.status === 'active')
      .reduce((sum, s) => {
        const p = toPaise(s.amount);
        if (s.frequency === 'daily') return sum + p * 30;
        if (s.frequency === 'weekly') return sum + p * 4;
        if (s.frequency === 'monthly') return sum + p;
        if (s.frequency === 'yearly') return sum + Math.round(p / 12);
        return sum + p;
      }, 0);

    res.status(200).json({
      success: true,
      count: schedules.length,
      activeCount,
      monthlyCommitment: fromPaise(monthlyCommitmentPaise),
      schedules,
    });
  } catch (error) {
    if (error && error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: `A payment for "${req.body?.title || 'this schedule'}" was already recorded for this cycle. Duplicate prevented.`,
      });
    }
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

    const userTimezone = req.user?.timezone || 'Asia/Kolkata';
    if (nextDueDate) {
      const validNextDue = parseValidDate(nextDueDate);
      if (validNextDue) {
        recurring.nextDueDate = validNextDue;
        recurring.anchorDay = getZonedDateParts(validNextDue, userTimezone).day;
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
    if (error && error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: `A payment for "${req.body?.title || 'this schedule'}" was already recorded for this cycle. Duplicate prevented.`,
      });
    }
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
    if (error && error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: `A payment for "${req.body?.title || 'this schedule'}" was already recorded for this cycle. Duplicate prevented.`,
      });
    }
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
    if (error && error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: `A payment for "${req.body?.title || 'this schedule'}" was already recorded for this cycle. Duplicate prevented.`,
      });
    }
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

    const userTimezone = req.user?.timezone || 'Asia/Kolkata';
    const validPaymentDate = parseValidDate(req.body && req.body.date) || new Date();
    const cycleDay = getZonedDateString(validPaymentDate, userTimezone);

    const existingExpense = await Expense.findOne({
      userId: req.user._id,
      recurringId: recurring._id,
      isDeleted: { $ne: true },
      recurringCycleDay: cycleDay,
    });

    if (existingExpense) {
      return res.status(400).json({
        success: false,
        message: `A payment for "${recurring.title}" was already recorded for this date (${cycleDay}). Duplicate prevented.`,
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
      recurringCycleDay: cycleDay,
    });

    // Advance next due date safely with anchor day preservation
    recurring.lastProcessedDate = validPaymentDate;
    recurring.nextDueDate = calculateNextDueDate(recurring.nextDueDate, recurring.frequency, recurring.anchorDay, userTimezone);
    await recurring.save();

    // Server messages must not hard-code the rupee symbol (Addendum 4)
    res.status(201).json({
      success: true,
      message: `Payment of ${recurring.amount} for "${recurring.title}" recorded successfully. Next due: ${recurring.nextDueDate.toDateString()}`,
      expense,
      recurring,
    });
  } catch (error) {
    if (error && error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: `A payment for "${req.body?.title || 'this schedule'}" was already recorded for this cycle. Duplicate prevented.`,
      });
    }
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
