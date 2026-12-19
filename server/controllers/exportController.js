const { Expense } = require('../models/Expense');
const { Income } = require('../models/Income');
const { Savings } = require('../models/Savings');
const { SavingsGoal } = require('../models/SavingsGoal');
const { Budget } = require('../models/Budget');
const { Recurring } = require('../models/Recurring');
const { Category } = require('../models/Category');
const User = require('../models/User');
const { sanitizeCsvCell, parseValidDate, toPaise, fromPaise } = require('../utils/money');
const { getMonthBoundaries, getZonedDateParts } = require('../utils/dateUtils');

// @desc    Export financial records as CSV (Expenses, Income, Savings, Goals, or Monthly Report)
// @route   GET /api/export/csv
// @access  Private
// Protected against CSV formula injection with UTF-8 BOM (Phase 2.7)
const exportCSV = async (req, res, next) => {
  try {
    const { type = 'expenses', startDate, endDate, month, year } = req.query;
    const userId = req.user._id;

    const dateFilter = {};
    const validStartDate = parseValidDate(startDate);
    const validEndDate = parseValidDate(endDate);

    if (validStartDate || validEndDate) {
      dateFilter.date = {};
      if (validStartDate) dateFilter.date.$gte = validStartDate;
      if (validEndDate) {
        const end = new Date(validEndDate);
        end.setHours(23, 59, 59, 999);
        dateFilter.date.$lte = end;
      }
    } else if (month && year) {
      const m = parseInt(month, 10);
      const y = parseInt(year, 10);
      if (m >= 1 && m <= 12 && y >= 1900 && y <= 2100) {
        const userTimezone = req.user?.timezone || 'Asia/Kolkata';
        const { startOfMonth, endOfMonth } = getMonthBoundaries(y, m, userTimezone);
        dateFilter.date = { $gte: startOfMonth, $lte: endOfMonth };
      }
    }

    let csvContent = '';
    let fileName = `expensetrack-${type}-${new Date().toISOString().split('T')[0]}.csv`;

    switch (type) {
      case 'expenses': {
        const query = { userId, isDeleted: { $ne: true }, ...dateFilter };
        const expenses = await Expense.find(query).sort({ date: -1 });

        const headers = ['Date', 'Title', 'Category', 'Amount', 'Payment Method', 'Notes'];
        const rows = expenses.map((e) => [
          sanitizeCsvCell(new Date(e.date).toISOString().split('T')[0]),
          sanitizeCsvCell(e.title),
          sanitizeCsvCell(e.category),
          sanitizeCsvCell(e.amount),
          sanitizeCsvCell(e.paymentMethod),
          sanitizeCsvCell(e.notes || ''),
        ]);

        csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
        break;
      }

      case 'income': {
        const query = { userId, isDeleted: { $ne: true }, ...dateFilter };
        const incomes = await Income.find(query).sort({ date: -1 });

        const headers = ['Date', 'Title', 'Category', 'Amount', 'Notes'];
        const rows = incomes.map((i) => [
          sanitizeCsvCell(new Date(i.date).toISOString().split('T')[0]),
          sanitizeCsvCell(i.title),
          sanitizeCsvCell(i.category),
          sanitizeCsvCell(i.amount),
          sanitizeCsvCell(i.notes || ''),
        ]);

        csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
        break;
      }

      case 'savings': {
        const query = { userId, ...dateFilter };
        const savings = await Savings.find(query).populate('goalId', 'name').sort({ date: -1 });

        const headers = ['Date', 'Type', 'Amount', 'Goal', 'Notes'];
        const rows = savings.map((s) => [
          sanitizeCsvCell(new Date(s.date).toISOString().split('T')[0]),
          sanitizeCsvCell(s.type),
          sanitizeCsvCell(s.amount),
          sanitizeCsvCell(s.goalId?.name || 'General Savings'),
          sanitizeCsvCell(s.note || ''),
        ]);

        csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
        break;
      }

      case 'goals': {
        const goals = await SavingsGoal.find({ userId }).sort({ createdAt: -1 });

        const headers = ['Goal Name', 'Category', 'Target Amount', 'Current Amount', 'Remaining', 'Status', 'Target Date', 'Description'];
        const rows = goals.map((g) => [
          sanitizeCsvCell(g.name),
          sanitizeCsvCell(g.category),
          sanitizeCsvCell(g.targetAmount),
          sanitizeCsvCell(g.currentAmount),
          sanitizeCsvCell(fromPaise(toPaise(g.targetAmount) - toPaise(g.currentAmount))),
          sanitizeCsvCell(g.status),
          sanitizeCsvCell(g.targetDate ? new Date(g.targetDate).toISOString().split('T')[0] : 'None'),
          sanitizeCsvCell(g.description || ''),
        ]);

        csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
        break;
      }

      case 'monthly':
      default: {
        const userTimezone = req.user?.timezone || 'Asia/Kolkata';
        const zonedNow = getZonedDateParts(new Date(), userTimezone);
        const m = parseInt(month, 10) || zonedNow.month;
        const y = parseInt(year, 10) || zonedNow.year;
        const { startOfMonth, endOfMonth } = getMonthBoundaries(y, m, userTimezone);

        const [monthExpenses, monthIncomes, monthSavings] = await Promise.all([
          Expense.find({ userId, isDeleted: { $ne: true }, date: { $gte: startOfMonth, $lte: endOfMonth } }).sort({ date: 1 }),
          Income.find({ userId, isDeleted: { $ne: true }, date: { $gte: startOfMonth, $lte: endOfMonth } }).sort({ date: 1 }),
          Savings.find({ userId, date: { $gte: startOfMonth, $lte: endOfMonth } }).sort({ date: 1 }),
        ]);

        const headers = ['Date', 'Transaction Type', 'Title', 'Category', 'Inflow (+)', 'Outflow (-)', 'Notes'];
        const combined = [];

        monthIncomes.forEach((i) => {
          combined.push([
            sanitizeCsvCell(new Date(i.date).toISOString().split('T')[0]),
            sanitizeCsvCell('Income'),
            sanitizeCsvCell(i.title),
            sanitizeCsvCell(i.category),
            sanitizeCsvCell(i.amount),
            sanitizeCsvCell(0),
            sanitizeCsvCell(i.notes || ''),
          ]);
        });

        monthExpenses.forEach((e) => {
          combined.push([
            sanitizeCsvCell(new Date(e.date).toISOString().split('T')[0]),
            sanitizeCsvCell('Expense'),
            sanitizeCsvCell(e.title),
            sanitizeCsvCell(e.category),
            sanitizeCsvCell(0),
            sanitizeCsvCell(e.amount),
            sanitizeCsvCell(e.notes || ''),
          ]);
        });

        monthSavings.forEach((s) => {
          combined.push([
            sanitizeCsvCell(new Date(s.date).toISOString().split('T')[0]),
            sanitizeCsvCell(s.type === 'deposit' ? 'Savings Deposit' : 'Savings Withdrawal'),
            sanitizeCsvCell(s.note || 'Savings Transaction'),
            sanitizeCsvCell('Savings'),
            sanitizeCsvCell(s.type === 'withdrawal' ? s.amount : 0),
            sanitizeCsvCell(s.type === 'deposit' ? s.amount : 0),
            sanitizeCsvCell('Savings Vault transfer'),
          ]);
        });

        combined.sort((a, b) => a[0].localeCompare(b[0]));
        csvContent = [headers.join(','), ...combined.map((r) => r.join(','))].join('\n');
        fileName = `expensetrack-financial-report-${y}-${String(m).padStart(2, '0')}.csv`;
        break;
      }
    }

    // Add UTF-8 BOM for Microsoft Excel compatibility
    const bomCsv = '\uFEFF' + csvContent;

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.status(200).send(bomCsv);
  } catch (error) {
    next(error);
  }
};

// @desc    Full JSON Account Data Backup (Phase 4.5)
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

    const backupData = {
      version: '2.0.0',
      exportedAt: new Date().toISOString(),
      user: {
        name: user.name,
        email: user.email,
        currency: user.currency,
        timezone: user.timezone,
        openingBalance: user.openingBalance,
        dashboardPreferences: user.dashboardPreferences,
        reminders: user.reminders,
      },
      data: {
        expenses,
        incomes,
        savings,
        goals,
        budgets,
        recurring,
        categories,
      },
    };

    res.setHeader('Content-Type', 'application/json');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="expensetrack-backup-${new Date().toISOString().split('T')[0]}.json"`
    );
    res.status(200).json(backupData);
  } catch (error) {
    next(error);
  }
};

// @desc    Full JSON Account Data Restore (Phase 4.6 & Addendum 2)
// Handled in Phase 4 with full transaction and validation safeguards
const restoreFullBackup = async (req, res, next) => {
  // Delegate to restore service
  const { handleRestore } = require('../services/restoreService');
  return handleRestore(req, res, next);
};

module.exports = {
  exportCSV,
  exportFullBackup,
  restoreFullBackup,
};
