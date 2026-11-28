const { Expense } = require('../models/Expense');
const { Income } = require('../models/Income');
const { Savings } = require('../models/Savings');

// @desc    Get monthly calendar transactions matrix and day-by-day aggregates
// @route   GET /api/calendar
// @access  Private
const getCalendarData = async (req, res, next) => {
  try {
    const now = new Date();
    const month = parseInt(req.query.month, 10) || now.getMonth() + 1;
    const year = parseInt(req.query.year, 10) || now.getFullYear();

    const startOfMonth = new Date(year, month - 1, 1);
    const endOfMonth = new Date(year, month, 0, 23, 59, 59, 999);

    // Fetch expenses, income, savings for this month
    const [expenses, incomes, savings] = await Promise.all([
      Expense.find({
        userId: req.user._id,
        isDeleted: { $ne: true },
        date: { $gte: startOfMonth, $lte: endOfMonth },
      }).sort({ date: 1 }),

      Income.find({
        userId: req.user._id,
        isDeleted: { $ne: true },
        date: { $gte: startOfMonth, $lte: endOfMonth },
      }).sort({ date: 1 }),

      Savings.find({
        userId: req.user._id,
        date: { $gte: startOfMonth, $lte: endOfMonth },
      })
        .populate('goalId', 'name')
        .sort({ date: 1 }),
    ]);

    // Group items by day string 'YYYY-MM-DD'
    const daysMap = {};
    const totalDaysInMonth = new Date(year, month, 0).getDate();

    for (let day = 1; day <= totalDaysInMonth; day++) {
      const dayStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      daysMap[dayStr] = {
        date: dayStr,
        day,
        totalExpenses: 0,
        totalIncome: 0,
        totalSavings: 0,
        transactionsCount: 0,
        items: [],
      };
    }

    expenses.forEach((exp) => {
      const d = new Date(exp.date);
      const dayStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      if (daysMap[dayStr]) {
        daysMap[dayStr].totalExpenses += exp.amount;
        daysMap[dayStr].transactionsCount += 1;
        daysMap[dayStr].items.push({
          _id: exp._id,
          type: 'expense',
          title: exp.title,
          amount: exp.amount,
          category: exp.category,
          paymentMethod: exp.paymentMethod,
          date: exp.date,
          notes: exp.notes,
        });
      }
    });

    incomes.forEach((inc) => {
      const d = new Date(inc.date);
      const dayStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      if (daysMap[dayStr]) {
        daysMap[dayStr].totalIncome += inc.amount;
        daysMap[dayStr].transactionsCount += 1;
        daysMap[dayStr].items.push({
          _id: inc._id,
          type: 'income',
          title: inc.title,
          amount: inc.amount,
          category: inc.category,
          date: inc.date,
          notes: inc.notes,
        });
      }
    });

    savings.forEach((sav) => {
      const d = new Date(sav.date);
      const dayStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      if (daysMap[dayStr]) {
        if (sav.type === 'deposit') {
          daysMap[dayStr].totalSavings += sav.amount;
        }
        daysMap[dayStr].transactionsCount += 1;
        daysMap[dayStr].items.push({
          _id: sav._id,
          type: 'savings',
          savingsType: sav.type,
          title: sav.note || (sav.type === 'deposit' ? 'Savings Deposit' : 'Savings Withdrawal'),
          amount: sav.amount,
          category: sav.goalId?.name || 'General Savings',
          date: sav.date,
        });
      }
    });

    const totalMonthExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);
    const totalMonthIncome = incomes.reduce((sum, i) => sum + i.amount, 0);
    const daysWithExpenses = Object.values(daysMap).filter((d) => d.totalExpenses > 0).length;
    const avgDailyExpense = daysWithExpenses > 0 ? Math.round(totalMonthExpenses / daysWithExpenses) : 0;

    res.status(200).json({
      success: true,
      month,
      year,
      summary: {
        totalMonthExpenses,
        totalMonthIncome,
        daysWithExpenses,
        avgDailyExpense,
        totalTransactions: expenses.length + incomes.length + savings.length,
      },
      days: Object.values(daysMap),
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getCalendarData,
};
