const { Expense } = require('../models/Expense');
const { Income } = require('../models/Income');
const { Savings } = require('../models/Savings');
const { getMonthBoundaries, getZonedDateParts, getZonedDateString } = require('../utils/dateUtils');
const { toPaise, fromPaise, sumPaise } = require('../utils/money');

// @desc    Get monthly calendar transactions matrix and day-by-day aggregates
// @route   GET /api/calendar
// @access  Private
const getCalendarData = async (req, res, next) => {
  try {
    const userTimezone = req.user?.timezone || 'Asia/Kolkata';
    const zonedNow = getZonedDateParts(new Date(), userTimezone);
    const rawMonth = parseInt(req.query.month, 10);
    const rawYear = parseInt(req.query.year, 10);

    const month = !isNaN(rawMonth) && rawMonth >= 1 && rawMonth <= 12 ? rawMonth : zonedNow.month;
    const year = !isNaN(rawYear) && rawYear >= 1900 && rawYear <= 2100 ? rawYear : zonedNow.year;

    const { startOfMonth, endOfMonth, daysInMonth } = getMonthBoundaries(year, month, userTimezone);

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

    const daysMap = {};
    for (let day = 1; day <= daysInMonth; day++) {
      const dayStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      daysMap[dayStr] = {
        date: dayStr,
        day,
        totalExpensesPaise: 0,
        totalIncomePaise: 0,
        totalSavingsPaise: 0,
        totalExpenses: 0,
        totalIncome: 0,
        totalSavings: 0,
        transactionsCount: 0,
        items: [],
      };
    }

    expenses.forEach((exp) => {
      const dayStr = getZonedDateString(exp.date, userTimezone);
      if (daysMap[dayStr]) {
        daysMap[dayStr].totalExpensesPaise += toPaise(exp.amount);
        daysMap[dayStr].totalExpenses = fromPaise(daysMap[dayStr].totalExpensesPaise);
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
      const dayStr = getZonedDateString(inc.date, userTimezone);
      if (daysMap[dayStr]) {
        daysMap[dayStr].totalIncomePaise += toPaise(inc.amount);
        daysMap[dayStr].totalIncome = fromPaise(daysMap[dayStr].totalIncomePaise);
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
      const dayStr = getZonedDateString(sav.date, userTimezone);
      if (daysMap[dayStr]) {
        if (sav.type === 'deposit') {
          daysMap[dayStr].totalSavingsPaise += toPaise(sav.amount);
          daysMap[dayStr].totalSavings = fromPaise(daysMap[dayStr].totalSavingsPaise);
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

    const days = Object.values(daysMap).map(({ totalExpensesPaise, totalIncomePaise, totalSavingsPaise, ...rest }) => rest);
    const monthExpensesPaise = sumPaise(expenses.map((e) => e.amount));
    const monthIncomePaise = sumPaise(incomes.map((i) => i.amount));
    const monthSavingsDepositsPaise = sumPaise(savings.filter((s) => s.type === 'deposit').map((d) => d.amount));

    res.status(200).json({
      success: true,
      month,
      year,
      summary: {
        totalExpenses: fromPaise(monthExpensesPaise),
        totalIncome: fromPaise(monthIncomePaise),
        totalSavingsDeposits: fromPaise(monthSavingsDepositsPaise),
        netCashFlow: fromPaise(monthIncomePaise - monthExpensesPaise),
        daysWithActivity: days.filter((d) => d.transactionsCount > 0).length,
      },
      days,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getCalendarData,
};
