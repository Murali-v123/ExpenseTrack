const { Expense } = require('../models/Expense');
const { Income } = require('../models/Income');
const { Savings } = require('../models/Savings');
const { SavingsGoal } = require('../models/SavingsGoal');
const { Budget } = require('../models/Budget');
const { Recurring } = require('../models/Recurring');
const { Category } = require('../models/Category');
const User = require('../models/User');

// Helper to escape CSV values
const csvEscape = (val) => {
  if (val === null || val === undefined) return '""';
  const str = String(val).replace(/"/g, '""');
  return `"${str}"`;
};

// @desc    Export financial records as CSV (Expenses, Income, Savings, Goals, or Monthly Report)
// @route   GET /api/export/csv
// @access  Private
const exportCSV = async (req, res, next) => {
  try {
    const { type = 'expenses', startDate, endDate, month, year } = req.query;
    const userId = req.user._id;

    const dateFilter = {};
    if (startDate || endDate) {
      dateFilter.date = {};
      if (startDate) dateFilter.date.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        dateFilter.date.$lte = end;
      }
    } else if (month && year) {
      const m = parseInt(month, 10);
      const y = parseInt(year, 10);
      const startOfMonth = new Date(y, m - 1, 1);
      const endOfMonth = new Date(y, m, 0, 23, 59, 59, 999);
      dateFilter.date = { $gte: startOfMonth, $lte: endOfMonth };
    }

    let csvContent = '';
    let fileName = `expensetrack-${type}-${new Date().toISOString().split('T')[0]}.csv`;

    switch (type) {
      case 'expenses': {
        const query = { userId, isDeleted: { $ne: true }, ...dateFilter };
        const expenses = await Expense.find(query).sort({ date: -1 });

        const headers = ['Date', 'Title', 'Category', 'Amount', 'Payment Method', 'Notes'];
        const rows = expenses.map((e) => [
          csvEscape(new Date(e.date).toISOString().split('T')[0]),
          csvEscape(e.title),
          csvEscape(e.category),
          csvEscape(e.amount),
          csvEscape(e.paymentMethod),
          csvEscape(e.notes || ''),
        ]);

        csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
        break;
      }

      case 'income': {
        const query = { userId, isDeleted: { $ne: true }, ...dateFilter };
        const incomes = await Income.find(query).sort({ date: -1 });

        const headers = ['Date', 'Title', 'Category', 'Amount', 'Notes'];
        const rows = incomes.map((i) => [
          csvEscape(new Date(i.date).toISOString().split('T')[0]),
          csvEscape(i.title),
          csvEscape(i.category),
          csvEscape(i.amount),
          csvEscape(i.notes || ''),
        ]);

        csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
        break;
      }

      case 'savings': {
        const query = { userId, ...dateFilter };
        const savings = await Savings.find(query).populate('goalId', 'name').sort({ date: -1 });

        const headers = ['Date', 'Type', 'Amount', 'Goal', 'Notes'];
        const rows = savings.map((s) => [
          csvEscape(new Date(s.date).toISOString().split('T')[0]),
          csvEscape(s.type),
          csvEscape(s.amount),
          csvEscape(s.goalId?.name || 'General Savings'),
          csvEscape(s.note || ''),
        ]);

        csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
        break;
      }

      case 'goals': {
        const goals = await SavingsGoal.find({ userId }).sort({ createdAt: -1 });

        const headers = ['Goal Name', 'Category', 'Target Amount', 'Current Amount', 'Remaining', 'Status', 'Target Date', 'Description'];
        const rows = goals.map((g) => [
          csvEscape(g.name),
          csvEscape(g.category),
          csvEscape(g.targetAmount),
          csvEscape(g.currentAmount),
          csvEscape(Math.max(0, g.targetAmount - g.currentAmount)),
          csvEscape(g.status),
          csvEscape(g.targetDate ? new Date(g.targetDate).toISOString().split('T')[0] : 'None'),
          csvEscape(g.description || ''),
        ]);

        csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
        break;
      }

      case 'monthly':
      default: {
        const now = new Date();
        const m = parseInt(month, 10) || now.getMonth() + 1;
        const y = parseInt(year, 10) || now.getFullYear();
        const startOfMonth = new Date(y, m - 1, 1);
        const endOfMonth = new Date(y, m, 0, 23, 59, 59, 999);

        const [monthExpenses, monthIncomes, monthSavings] = await Promise.all([
          Expense.find({ userId, isDeleted: { $ne: true }, date: { $gte: startOfMonth, $lte: endOfMonth } }).sort({ date: 1 }),
          Income.find({ userId, isDeleted: { $ne: true }, date: { $gte: startOfMonth, $lte: endOfMonth } }).sort({ date: 1 }),
          Savings.find({ userId, date: { $gte: startOfMonth, $lte: endOfMonth } }).sort({ date: 1 }),
        ]);

        const headers = ['Date', 'Transaction Type', 'Title', 'Category', 'Inflow (+)', 'Outflow (-)', 'Notes'];
        const combined = [];

        monthIncomes.forEach((i) => {
          combined.push([
            csvEscape(new Date(i.date).toISOString().split('T')[0]),
            csvEscape('Income'),
            csvEscape(i.title),
            csvEscape(i.category),
            csvEscape(i.amount),
            csvEscape(0),
            csvEscape(i.notes || ''),
          ]);
        });

        monthExpenses.forEach((e) => {
          combined.push([
            csvEscape(new Date(e.date).toISOString().split('T')[0]),
            csvEscape('Expense'),
            csvEscape(e.title),
            csvEscape(e.category),
            csvEscape(0),
            csvEscape(e.amount),
            csvEscape(e.notes || ''),
          ]);
        });

        monthSavings.forEach((s) => {
          combined.push([
            csvEscape(new Date(s.date).toISOString().split('T')[0]),
            csvEscape(s.type === 'deposit' ? 'Savings Deposit' : 'Savings Withdrawal'),
            csvEscape(s.note || 'Savings Transaction'),
            csvEscape('Savings'),
            csvEscape(s.type === 'withdrawal' ? s.amount : 0),
            csvEscape(s.type === 'deposit' ? s.amount : 0),
            csvEscape('Savings Vault transfer'),
          ]);
        });

        combined.sort((a, b) => a[0].localeCompare(b[0]));
        csvContent = [headers.join(','), ...combined.map((r) => r.join(','))].join('\n');
        fileName = `expensetrack-financial-report-${y}-${String(m).padStart(2, '0')}.csv`;
        break;
      }
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.status(200).send(csvContent);
  } catch (error) {
    next(error);
  }
};

// @desc    Full JSON Account Data Backup
// @route   GET /api/export/backup
// @access  Private
const exportFullBackup = async (req, res, next) => {
  try {
    const userId = req.user._id;

    const [user, expenses, incomes, savings, goals, budgets, recurring, categories] = await Promise.all([
      User.findById(userId).select('-passwordHash'),
      Expense.find({ userId }),
      Income.find({ userId }),
      Savings.find({ userId }),
      SavingsGoal.find({ userId }),
      Budget.find({ userId }),
      Recurring.find({ userId }),
      Category.find({ userId }),
    ]);

    const backupPayload = {
      version: '1.0',
      exportDate: new Date().toISOString(),
      user: {
        name: user.name,
        email: user.email,
        currency: user.currency,
        openingBalance: user.openingBalance || 0,
        dashboardPreferences: user.dashboardPreferences,
        reminders: user.reminders,
      },
      expenses,
      incomes,
      savings,
      goals,
      budgets,
      recurring,
      categories,
    };

    res.setHeader('Content-Type', 'application/json');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="expensetrack-backup-${new Date().toISOString().split('T')[0]}.json"`
    );
    res.status(200).json(backupPayload);
  } catch (error) {
    next(error);
  }
};

// @desc    Restore Account Data from JSON Backup (with validation & overwrite confirmation)
// @route   POST /api/export/restore
// @access  Private
const restoreFullBackup = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { backupData, confirmOverwrite } = req.body;

    if (!backupData || !backupData.version) {
      return res.status(400).json({
        success: false,
        message: 'Invalid backup format. File must be a valid ExpenseTrack JSON archive.',
      });
    }

    if (!confirmOverwrite) {
      return res.status(400).json({
        success: false,
        message: 'Confirmation required before restoring backup data.',
      });
    }

    // Safely restore data scoped strictly to current authenticated user
    // Optional: clear existing records to perform a clean restore
    await Promise.all([
      Expense.deleteMany({ userId }),
      Income.deleteMany({ userId }),
      Savings.deleteMany({ userId }),
      SavingsGoal.deleteMany({ userId }),
      Budget.deleteMany({ userId }),
      Recurring.deleteMany({ userId }),
      Category.deleteMany({ userId }),
    ]);

    // Insert restored items scoped to req.user._id
    if (Array.isArray(backupData.expenses) && backupData.expenses.length > 0) {
      const expensesToInsert = backupData.expenses.map((e) => {
        const { _id, ...rest } = e;
        return { ...rest, userId };
      });
      await Expense.insertMany(expensesToInsert);
    }

    if (Array.isArray(backupData.incomes) && backupData.incomes.length > 0) {
      const incomesToInsert = backupData.incomes.map((i) => {
        const { _id, ...rest } = i;
        return { ...rest, userId };
      });
      await Income.insertMany(incomesToInsert);
    }

    if (Array.isArray(backupData.goals) && backupData.goals.length > 0) {
      const goalsToInsert = backupData.goals.map((g) => {
        const { _id, ...rest } = g;
        return { ...rest, userId };
      });
      await SavingsGoal.insertMany(goalsToInsert);
    }

    if (Array.isArray(backupData.savings) && backupData.savings.length > 0) {
      const savingsToInsert = backupData.savings.map((s) => {
        const { _id, ...rest } = s;
        return { ...rest, userId };
      });
      await Savings.insertMany(savingsToInsert);
    }

    if (Array.isArray(backupData.budgets) && backupData.budgets.length > 0) {
      const budgetsToInsert = backupData.budgets.map((b) => {
        const { _id, ...rest } = b;
        return { ...rest, userId };
      });
      await Budget.insertMany(budgetsToInsert);
    }

    if (Array.isArray(backupData.recurring) && backupData.recurring.length > 0) {
      const recurringToInsert = backupData.recurring.map((r) => {
        const { _id, ...rest } = r;
        return { ...rest, userId };
      });
      await Recurring.insertMany(recurringToInsert);
    }

    if (Array.isArray(backupData.categories) && backupData.categories.length > 0) {
      const categoriesToInsert = backupData.categories.map((c) => {
        const { _id, ...rest } = c;
        return { ...rest, userId };
      });
      await Category.insertMany(categoriesToInsert);
    }

    // Update user preferences & opening balance if in backup
    if (backupData.user) {
      const currentUser = await User.findById(userId);
      if (backupData.user.currency) currentUser.currency = backupData.user.currency;
      if (backupData.user.openingBalance !== undefined) {
        currentUser.openingBalance = Number(backupData.user.openingBalance) || 0;
      }
      if (backupData.user.dashboardPreferences) {
        currentUser.dashboardPreferences = backupData.user.dashboardPreferences;
      }
      if (backupData.user.reminders) {
        currentUser.reminders = backupData.user.reminders;
      }
      await currentUser.save();
    }

    res.status(200).json({
      success: true,
      message: 'Account financial records successfully restored from backup',
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  exportCSV,
  exportFullBackup,
  restoreFullBackup,
};
