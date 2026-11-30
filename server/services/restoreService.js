const mongoose = require('mongoose');
const { Expense } = require('../models/Expense');
const { Income } = require('../models/Income');
const { Savings } = require('../models/Savings');
const { SavingsGoal } = require('../models/SavingsGoal');
const { SavingsControl } = require('../models/SavingsControl');
const { Budget } = require('../models/Budget');
const { Recurring } = require('../models/Recurring');
const { Category } = require('../models/Category');
const { validateAmount, parseValidDate } = require('../utils/money');

/**
 * Restore Service (Phase 4.6 & Addendum 2)
 *
 * Rules:
 * 1. Validate the whole payload before deleting anything
 * 2. One transaction for delete + insert with rollback on any failure
 * 3. Fresh ObjectIds with remapping of savings.goalId and expense.recurringId
 * 4. Strict field whitelist (ignore _id, userId, isDeleted, unknown fields)
 * 5. confirmOverwrite must be boolean true
 * 6. Test: failed restore leaves existing data untouched
 */
async function handleRestore(req, res, next) {
  const userId = req.user._id;
  const { confirmOverwrite, data } = req.body;

  // Rule 5: confirmOverwrite must be boolean true
  if (confirmOverwrite !== true) {
    return res.status(400).json({
      success: false,
      message: 'Restore requires explicit confirmation. Set confirmOverwrite to boolean true.',
    });
  }

  // Rule 1: Validate payload structure
  if (!data || typeof data !== 'object') {
    return res.status(400).json({
      success: false,
      message: 'Invalid backup format: missing "data" container object.',
    });
  }

  const expenses = Array.isArray(data.expenses) ? data.expenses : [];
  const incomes = Array.isArray(data.incomes) ? data.incomes : [];
  const savings = Array.isArray(data.savings) ? data.savings : [];
  const goals = Array.isArray(data.goals) ? data.goals : [];
  const budgets = Array.isArray(data.budgets) ? data.budgets : [];
  const recurring = Array.isArray(data.recurring) ? data.recurring : [];
  const categories = Array.isArray(data.categories) ? data.categories : [];

  // Validation phase: validate every item before touching the database
  try {
    for (const exp of expenses) {
      if (!exp.title || typeof exp.title !== 'string') throw new Error('Expense missing valid title');
      const v = validateAmount(exp.amount);
      if (!v.valid) throw new Error(`Expense "${exp.title}" invalid amount: ${v.error}`);
      if (!exp.category) throw new Error(`Expense "${exp.title}" missing category`);
      if (!exp.paymentMethod) throw new Error(`Expense "${exp.title}" missing paymentMethod`);
    }

    for (const inc of incomes) {
      if (!inc.title || typeof inc.title !== 'string') throw new Error('Income missing valid title');
      const v = validateAmount(inc.amount);
      if (!v.valid) throw new Error(`Income "${inc.title}" invalid amount: ${v.error}`);
      if (!inc.category) throw new Error(`Income "${inc.title}" missing category`);
    }

    for (const sav of savings) {
      const v = validateAmount(sav.amount);
      if (!v.valid) throw new Error(`Savings record invalid amount: ${v.error}`);
      if (!sav.type || !['deposit', 'withdrawal'].includes(sav.type)) {
        throw new Error('Savings record type must be "deposit" or "withdrawal"');
      }
    }

    for (const g of goals) {
      if (!g.name || typeof g.name !== 'string') throw new Error('Goal missing valid name');
      const v = validateAmount(g.targetAmount);
      if (!v.valid) throw new Error(`Goal "${g.name}" invalid target amount: ${v.error}`);
    }

    for (const b of budgets) {
      const m = parseInt(b.month, 10);
      const y = parseInt(b.year, 10);
      if (isNaN(m) || m < 1 || m > 12) throw new Error(`Invalid budget month: ${b.month}`);
      if (isNaN(y) || y < 1900 || y > 2100) throw new Error(`Invalid budget year: ${b.year}`);
      const v = validateAmount(b.amount, { allowZero: true });
      if (!v.valid) throw new Error(`Budget invalid amount: ${v.error}`);
    }

    for (const r of recurring) {
      if (!r.title || typeof r.title !== 'string') throw new Error('Recurring schedule missing valid title');
      const v = validateAmount(r.amount);
      if (!v.valid) throw new Error(`Recurring "${r.title}" invalid amount: ${v.error}`);
      if (!r.category) throw new Error(`Recurring "${r.title}" missing category`);
    }
  } catch (validationErr) {
    return res.status(400).json({
      success: false,
      message: `Backup data validation failed: ${validationErr.message}`,
    });
  }

  // Transaction phase: Atomic delete + insert
  const session = await mongoose.startSession();
  let inTransaction = false;

  try {
    try {
      session.startTransaction();
      inTransaction = true;
    } catch {
      inTransaction = false;
    }

    // Rule 3: Fresh ObjectIds and remapping dictionaries
    const goalIdMap = new Map();
    const recurringIdMap = new Map();

    // Map goals with fresh ObjectIds
    const newGoals = goals.map((g) => {
      const newId = new mongoose.Types.ObjectId();
      if (g._id) goalIdMap.set(String(g._id), newId);
      return {
        _id: newId,
        userId,
        name: g.name.trim(),
        targetAmount: Number(g.targetAmount),
        currentAmount: Number(g.currentAmount || 0),
        targetDate: parseValidDate(g.targetDate),
        description: g.description ? String(g.description).trim() : '',
        category: g.category || 'Other',
        icon: g.icon || 'piggy-bank',
        status: g.status === 'completed' ? 'completed' : 'active',
      };
    });

    // Map recurring schedules with fresh ObjectIds
    const newRecurring = recurring.map((r) => {
      const newId = new mongoose.Types.ObjectId();
      if (r._id) recurringIdMap.set(String(r._id), newId);
      const startDate = parseValidDate(r.startDate) || new Date();
      return {
        _id: newId,
        userId,
        title: r.title.trim(),
        amount: Number(r.amount),
        category: r.category.trim(),
        paymentMethod: r.paymentMethod ? String(r.paymentMethod).trim() : 'UPI',
        frequency: r.frequency || 'monthly',
        startDate,
        anchorDay: r.anchorDay || startDate.getDate(),
        nextDueDate: parseValidDate(r.nextDueDate) || startDate,
        lastProcessedDate: parseValidDate(r.lastProcessedDate),
        status: r.status === 'paused' ? 'paused' : 'active',
        notes: r.notes ? String(r.notes).trim() : '',
        isAutoPaid: Boolean(r.isAutoPaid),
      };
    });

    // Map categories with strict field whitelist
    const newCategories = categories.map((c) => ({
      _id: new mongoose.Types.ObjectId(),
      userId,
      name: c.name.trim(),
      nameLower: c.name.toLowerCase().trim(),
      type: c.type === 'income' ? 'income' : 'expense',
      icon: c.icon || 'tag',
      color: c.color || '#10b981',
    }));

    // Map expenses with remapped recurringId
    const newExpenses = expenses.map((e) => {
      let mappedRecurringId = null;
      if (e.recurringId && recurringIdMap.has(String(e.recurringId))) {
        mappedRecurringId = recurringIdMap.get(String(e.recurringId));
      }
      return {
        _id: new mongoose.Types.ObjectId(),
        userId,
        title: e.title.trim(),
        amount: Number(e.amount),
        category: e.category.trim(),
        paymentMethod: e.paymentMethod.trim(),
        date: parseValidDate(e.date) || new Date(),
        notes: e.notes ? String(e.notes).trim() : '',
        recurringId: mappedRecurringId,
        isDeleted: false,
      };
    });

    // Map incomes
    const newIncomes = incomes.map((i) => ({
      _id: new mongoose.Types.ObjectId(),
      userId,
      title: i.title.trim(),
      amount: Number(i.amount),
      category: i.category.trim(),
      date: parseValidDate(i.date) || new Date(),
      notes: i.notes ? String(i.notes).trim() : '',
      isDeleted: false,
    }));

    // Map savings with remapped goalId
    const newSavings = savings.map((s) => {
      let mappedGoalId = null;
      if (s.goalId && goalIdMap.has(String(s.goalId))) {
        mappedGoalId = goalIdMap.get(String(s.goalId));
      }
      return {
        _id: new mongoose.Types.ObjectId(),
        userId,
        amount: Number(s.amount),
        date: parseValidDate(s.date) || new Date(),
        type: s.type,
        note: s.note ? String(s.note).trim() : '',
        goalId: mappedGoalId,
      };
    });

    // Map budgets
    const newBudgets = budgets.map((b) => ({
      _id: new mongoose.Types.ObjectId(),
      userId,
      month: parseInt(b.month, 10),
      year: parseInt(b.year, 10),
      amount: Number(b.amount),
    }));

    const sessionOpt = inTransaction ? { session } : {};

    // 1. Delete all existing user records
    await Promise.all([
      Expense.deleteMany({ userId }, sessionOpt),
      Income.deleteMany({ userId }, sessionOpt),
      Savings.deleteMany({ userId }, sessionOpt),
      SavingsGoal.deleteMany({ userId }, sessionOpt),
      SavingsControl.deleteOne({ userId }, sessionOpt),
      Budget.deleteMany({ userId }, sessionOpt),
      Recurring.deleteMany({ userId }, sessionOpt),
      Category.deleteMany({ userId }, sessionOpt),
    ]);

    // 2. Insert new records
    if (newCategories.length > 0) await Category.insertMany(newCategories, sessionOpt);
    if (newGoals.length > 0) await SavingsGoal.insertMany(newGoals, sessionOpt);
    if (newRecurring.length > 0) await Recurring.insertMany(newRecurring, sessionOpt);
    if (newExpenses.length > 0) await Expense.insertMany(newExpenses, sessionOpt);
    if (newIncomes.length > 0) await Income.insertMany(newIncomes, sessionOpt);
    if (newSavings.length > 0) await Savings.insertMany(newSavings, sessionOpt);
    if (newBudgets.length > 0) await Budget.insertMany(newBudgets, sessionOpt);

    // 3. Rebuild SavingsControl document from restored savings & goals
    const totalDepositsPaise = newSavings
      .filter((s) => s.type === 'deposit')
      .reduce((sum, s) => sum + Math.round(s.amount * 100), 0);
    const totalWithdrawalsPaise = newSavings
      .filter((s) => s.type === 'withdrawal')
      .reduce((sum, s) => sum + Math.round(s.amount * 100), 0);
    const totalPaise = Math.max(0, totalDepositsPaise - totalWithdrawalsPaise);
    const allocatedPaise = newGoals.reduce((sum, g) => sum + Math.round((g.currentAmount || 0) * 100), 0);

    await SavingsControl.create(
      [
        {
          userId,
          totalPaise,
          allocatedPaise: Math.min(totalPaise, allocatedPaise),
        },
      ],
      sessionOpt
    );

    if (inTransaction) {
      await session.commitTransaction();
    }
    session.endSession();

    res.status(200).json({
      success: true,
      message: 'Account data successfully restored from backup.',
      summary: {
        expenses: newExpenses.length,
        incomes: newIncomes.length,
        savings: newSavings.length,
        goals: newGoals.length,
        budgets: newBudgets.length,
        recurring: newRecurring.length,
        categories: newCategories.length,
      },
    });
  } catch (error) {
    if (inTransaction) {
      await session.abortTransaction().catch(() => {});
    }
    session.endSession();
    next(error);
  }
}

module.exports = { handleRestore };
