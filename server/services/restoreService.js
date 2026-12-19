const mongoose = require('mongoose');
const { Expense } = require('../models/Expense');
const { Income } = require('../models/Income');
const { Savings } = require('../models/Savings');
const { SavingsGoal } = require('../models/SavingsGoal');
const { SavingsControl } = require('../models/SavingsControl');
const { Budget } = require('../models/Budget');
const { Recurring } = require('../models/Recurring');
const { Category } = require('../models/Category');
const { validateAmount, parseValidDate, toPaise } = require('../utils/money');

/**
 * Validate full backup payload structurally, financially, and referentially
 * BEFORE starting a database transaction or touching any records.
 */
function validateBackupPayload(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Invalid backup format: missing "data" container object.');
  }

  const arrayFields = ['expenses', 'incomes', 'savings', 'goals', 'budgets', 'recurring', 'categories'];
  for (const field of arrayFields) {
    if (data[field] !== undefined && !Array.isArray(data[field])) {
      throw new Error(`Invalid backup format: "${field}" must be an array.`);
    }
  }

  const expenses = data.expenses || [];
  const incomes = data.incomes || [];
  const savings = data.savings || [];
  const goals = data.goals || [];
  const budgets = data.budgets || [];
  const recurring = data.recurring || [];
  const categories = data.categories || [];

  // Duplicate ID checks & reference sets
  const seenIds = (items, label) => {
    const ids = new Set();
    for (const item of items) {
      if (item && item._id !== undefined && item._id !== null) {
        const key = String(item._id);
        if (ids.has(key)) {
          throw new Error(`Duplicate ${label} record ID "${key}" in backup.`);
        }
        ids.add(key);
      }
    }
    return ids;
  };

  const goalIds = seenIds(goals, 'goal');
  const recurringIds = seenIds(recurring, 'recurring');
  seenIds(expenses, 'expense');
  seenIds(incomes, 'income');
  seenIds(savings, 'savings');
  seenIds(budgets, 'budget');
  seenIds(categories, 'category');

  // Check duplicate budgets for same (month, year) and duplicate categories for same (type, nameLower)
  const budgetKeys = new Set();
  for (const b of budgets) {
    const m = parseInt(b.month, 10);
    const y = parseInt(b.year, 10);
    if (isNaN(m) || m < 1 || m > 12) throw new Error(`Invalid budget month: ${b.month}`);
    if (isNaN(y) || y < 1900 || y > 2100) throw new Error(`Invalid budget year: ${b.year}`);
    const v = validateAmount(b.amount, { allowZero: true });
    if (!v.valid) throw new Error(`Budget invalid amount: ${v.error}`);
    const key = `${y}-${m}`;
    if (budgetKeys.has(key)) throw new Error(`Duplicate budget entry for ${key}`);
    budgetKeys.add(key);
  }

  const catKeys = new Set();
  for (const c of categories) {
    if (!c.name || typeof c.name !== 'string' || !c.name.trim()) {
      throw new Error('Category missing valid name');
    }
    const catType = c.type === 'income' ? 'income' : 'expense';
    const key = `${catType}:${c.name.toLowerCase().trim()}`;
    if (catKeys.has(key)) throw new Error(`Duplicate category "${c.name}" (${catType}) in backup.`);
    catKeys.add(key);
  }

  for (const r of recurring) {
    if (!r.title || typeof r.title !== 'string' || !r.title.trim()) throw new Error('Recurring schedule missing valid title');
    const v = validateAmount(r.amount);
    if (!v.valid) throw new Error(`Recurring "${r.title}" invalid amount: ${v.error}`);
    if (!r.category || typeof r.category !== 'string') throw new Error(`Recurring "${r.title}" missing category`);
  }

  for (const exp of expenses) {
    if (!exp.title || typeof exp.title !== 'string' || !exp.title.trim()) throw new Error('Expense missing valid title');
    const v = validateAmount(exp.amount);
    if (!v.valid) throw new Error(`Expense "${exp.title}" invalid amount: ${v.error}`);
    if (!exp.category || typeof exp.category !== 'string') throw new Error(`Expense "${exp.title}" missing category`);
    if (!exp.paymentMethod || typeof exp.paymentMethod !== 'string') throw new Error(`Expense "${exp.title}" missing paymentMethod`);
    if (exp.date && !parseValidDate(exp.date)) throw new Error(`Expense "${exp.title}" has invalid date`);
    if (exp.recurringId && !recurringIds.has(String(exp.recurringId))) {
      throw new Error(`Expense "${exp.title}" references missing recurringId "${exp.recurringId}"`);
    }
  }

  for (const inc of incomes) {
    if (!inc.title || typeof inc.title !== 'string' || !inc.title.trim()) throw new Error('Income missing valid title');
    const v = validateAmount(inc.amount);
    if (!v.valid) throw new Error(`Income "${inc.title}" invalid amount: ${v.error}`);
    if (!inc.category || typeof inc.category !== 'string') throw new Error(`Income "${inc.title}" missing category`);
    if (inc.date && !parseValidDate(inc.date)) throw new Error(`Income "${inc.title}" has invalid date`);
  }

  let totalDepositsPaise = 0;
  let totalWithdrawalsPaise = 0;
  for (const sav of savings) {
    const v = validateAmount(sav.amount);
    if (!v.valid) throw new Error(`Savings record invalid amount: ${v.error}`);
    if (!sav.type || !['deposit', 'withdrawal'].includes(sav.type)) {
      throw new Error('Savings record type must be "deposit" or "withdrawal"');
    }
    if (sav.date && !parseValidDate(sav.date)) throw new Error('Savings record has invalid date');
    if (sav.goalId && !goalIds.has(String(sav.goalId))) {
      throw new Error(`Savings record references missing goalId "${sav.goalId}"`);
    }
    if (sav.type === 'deposit') totalDepositsPaise += v.paise;
    else totalWithdrawalsPaise += v.paise;
  }

  if (totalWithdrawalsPaise > totalDepositsPaise) {
    throw new Error(
      `Invalid savings ledger in backup: withdrawals (${totalWithdrawalsPaise} paise) exceed deposits (${totalDepositsPaise} paise).`
    );
  }

  let allocatedPaise = 0;
  for (const g of goals) {
    if (!g.name || typeof g.name !== 'string' || !g.name.trim()) throw new Error('Goal missing valid name');
    const targetVal = validateAmount(g.targetAmount);
    if (!targetVal.valid) throw new Error(`Goal "${g.name}" invalid target amount: ${targetVal.error}`);
    const curVal = validateAmount(g.currentAmount !== undefined ? g.currentAmount : 0, { allowZero: true });
    if (!curVal.valid) throw new Error(`Goal "${g.name}" invalid currentAmount: ${curVal.error}`);
    allocatedPaise += curVal.paise;
  }

  const netSavingsPaise = totalDepositsPaise - totalWithdrawalsPaise;
  if (allocatedPaise > netSavingsPaise) {
    throw new Error(
      `Invalid goal allocations in backup: allocated (${allocatedPaise} paise) exceed net savings (${netSavingsPaise} paise).`
    );
  }

  return {
    expenses,
    incomes,
    savings,
    goals,
    budgets,
    recurring,
    categories,
    totalPaise: netSavingsPaise,
    allocatedPaise,
  };
}

/**
 * Atomic Restore Service
 * - Strictly requires MongoDB transactions (fails closed if unsupported, NO fallback)
 * - Validates entire payload before starting transaction or deleting anything
 * - Uses fresh ObjectIds with reference remapping and integer-paise totals
 */
async function handleRestore(req, res, next) {
  const userId = req.user._id;
  const { confirmOverwrite, data } = req.body;

  if (confirmOverwrite !== true) {
    return res.status(400).json({
      success: false,
      message: 'Restore requires explicit confirmation. Set confirmOverwrite to boolean true.',
    });
  }

  let validated;
  try {
    validated = validateBackupPayload(data);
  } catch (validationErr) {
    return res.status(400).json({
      success: false,
      message: `Backup data validation failed: ${validationErr.message}`,
    });
  }

  const {
    expenses,
    incomes,
    savings,
    goals,
    budgets,
    recurring,
    categories,
    totalPaise,
    allocatedPaise,
  } = validated;

  const session = await mongoose.startSession();
  try {
    const topologyType = session.client?.topology?.description?.type;
    if (topologyType === 'Single') {
      const err = new Error('Atomic restore requires MongoDB replica set transactions. Restore aborted with existing data preserved.');
      err.status = 503;
      throw err;
    }

    let summary;
    await session.withTransaction(async () => {
      const goalIdMap = new Map();
      const recurringIdMap = new Map();

      const newGoals = goals.map((g) => {
        const newId = new mongoose.Types.ObjectId();
        if (g._id) goalIdMap.set(String(g._id), newId);
        return {
          _id: newId,
          userId,
          name: g.name.trim(),
          targetAmount: validateAmount(g.targetAmount).amount,
          currentAmount: validateAmount(g.currentAmount !== undefined ? g.currentAmount : 0, { allowZero: true }).amount,
          targetDate: parseValidDate(g.targetDate),
          description: g.description ? String(g.description).trim() : '',
          category: g.category || 'Other',
          icon: g.icon || 'piggy-bank',
          status: g.status === 'completed' ? 'completed' : 'active',
        };
      });

      const newRecurring = recurring.map((r) => {
        const newId = new mongoose.Types.ObjectId();
        if (r._id) recurringIdMap.set(String(r._id), newId);
        const startDate = parseValidDate(r.startDate) || new Date();
        return {
          _id: newId,
          userId,
          title: r.title.trim(),
          amount: validateAmount(r.amount).amount,
          category: r.category.trim(),
          paymentMethod: r.paymentMethod ? String(r.paymentMethod).trim() : 'UPI',
          frequency: r.frequency || 'monthly',
          startDate,
          anchorDay: r.anchorDay || startDate.getUTCDate(),
          nextDueDate: parseValidDate(r.nextDueDate) || startDate,
          lastProcessedDate: parseValidDate(r.lastProcessedDate),
          status: r.status === 'paused' ? 'paused' : 'active',
          notes: r.notes ? String(r.notes).trim() : '',
          isAutoPaid: Boolean(r.isAutoPaid),
        };
      });

      const newCategories = categories.map((c) => ({
        _id: new mongoose.Types.ObjectId(),
        userId,
        name: c.name.trim(),
        nameLower: c.name.toLowerCase().trim(),
        type: c.type === 'income' ? 'income' : 'expense',
        icon: c.icon || 'tag',
        color: c.color || '#10b981',
      }));

      const newExpenses = expenses.map((e) => ({
        _id: new mongoose.Types.ObjectId(),
        userId,
        title: e.title.trim(),
        amount: validateAmount(e.amount).amount,
        category: e.category.trim(),
        paymentMethod: e.paymentMethod.trim(),
        date: parseValidDate(e.date) || new Date(),
        notes: e.notes ? String(e.notes).trim() : '',
        recurringId: e.recurringId && recurringIdMap.has(String(e.recurringId))
          ? recurringIdMap.get(String(e.recurringId))
          : null,
        recurringCycleDay: e.recurringCycleDay || null,
        isDeleted: false,
      }));

      const newIncomes = incomes.map((i) => ({
        _id: new mongoose.Types.ObjectId(),
        userId,
        title: i.title.trim(),
        amount: validateAmount(i.amount).amount,
        category: i.category.trim(),
        date: parseValidDate(i.date) || new Date(),
        notes: i.notes ? String(i.notes).trim() : '',
        isDeleted: false,
      }));

      const newSavings = savings.map((s) => ({
        _id: new mongoose.Types.ObjectId(),
        userId,
        amount: validateAmount(s.amount).amount,
        date: parseValidDate(s.date) || new Date(),
        type: s.type,
        note: s.note ? String(s.note).trim() : '',
        goalId: s.goalId && goalIdMap.has(String(s.goalId))
          ? goalIdMap.get(String(s.goalId))
          : null,
      }));

      const newBudgets = budgets.map((b) => ({
        _id: new mongoose.Types.ObjectId(),
        userId,
        month: parseInt(b.month, 10),
        year: parseInt(b.year, 10),
        amount: validateAmount(b.amount, { allowZero: true }).amount,
      }));

      const sessionOpt = { session };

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

      if (newCategories.length > 0) await Category.insertMany(newCategories, sessionOpt);
      if (newGoals.length > 0) await SavingsGoal.insertMany(newGoals, sessionOpt);
      if (newRecurring.length > 0) await Recurring.insertMany(newRecurring, sessionOpt);
      if (newExpenses.length > 0) await Expense.insertMany(newExpenses, sessionOpt);
      if (newIncomes.length > 0) await Income.insertMany(newIncomes, sessionOpt);
      if (newSavings.length > 0) await Savings.insertMany(newSavings, sessionOpt);
      if (newBudgets.length > 0) await Budget.insertMany(newBudgets, sessionOpt);

      await SavingsControl.create(
        [
          {
            userId,
            totalPaise,
            allocatedPaise,
            inconsistent: false,
            inconsistentReason: '',
          },
        ],
        sessionOpt
      );

      summary = {
        expenses: newExpenses.length,
        incomes: newIncomes.length,
        savings: newSavings.length,
        goals: newGoals.length,
        budgets: newBudgets.length,
        recurring: newRecurring.length,
        categories: newCategories.length,
      };
    });

    res.status(200).json({
      success: true,
      message: 'Account data successfully restored from backup.',
      summary,
    });
  } catch (error) {
    if (error && error.status === 503) {
      return res.status(503).json({ success: false, message: error.message });
    }
    next(error);
  } finally {
    await session.endSession();
  }
}

module.exports = { handleRestore, validateBackupPayload };
