const mongoose = require('mongoose');
const { Expense } = require('../models/Expense');
const { Income } = require('../models/Income');
const { Savings } = require('../models/Savings');
const { SavingsGoal } = require('../models/SavingsGoal');
const { Budget } = require('../models/Budget');
const User = require('../models/User');
const { calculateUserSavingsBalance } = require('./savingsController');
const { getMonthBoundaries, getZonedDateParts } = require('../utils/dateUtils');
const { toPaise, fromPaise } = require('../utils/money');

// Helper to get month name
const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

// Helper to generate deterministic, non-judgmental, actionable insights
const generateFinancialInsights = ({
  monthExpenses,
  priorMonthExpenses,
  monthIncome,
  monthNetSavings,
  budgetAmount,
  budgetUsagePercent,
  categoryBreakdown,
  priorCategoryBreakdown,
  currentWeekTxCount,
  priorWeekTxCount,
  daysRemainingInMonth,
}) => {
  const insights = [];

  // 1. Overall Expense Comparison with Prior Month
  if (priorMonthExpenses > 0 && monthExpenses > 0) {
    const diffPercent = Math.round(Math.abs((monthExpenses - priorMonthExpenses) / priorMonthExpenses) * 100);
    if (monthExpenses < priorMonthExpenses) {
      insights.push({
        type: 'positive',
        title: 'Spending Decreased',
        message: `Your total expenses are ${diffPercent}% lower compared with the same period last month.`,
      });
    } else if (monthExpenses > priorMonthExpenses && diffPercent >= 10) {
      insights.push({
        type: 'info',
        title: 'Spending Outlay Notice',
        message: `Your total expenses are ${diffPercent}% higher than last month.`,
      });
    }
  }

  // 2. Largest Expense Category
  if (categoryBreakdown && categoryBreakdown.length > 0) {
    const topCategory = categoryBreakdown[0];
    insights.push({
      type: 'info',
      title: 'Top Expenditure Category',
      message: `Your largest expense this month is ${topCategory.category} (${topCategory.percentage}% of total spending).`,
    });

    // Check if food or top category increased compared to last month
    const priorMatch = priorCategoryBreakdown?.find((c) => c._id === topCategory.category);
    if (priorMatch && topCategory.total > priorMatch.total) {
      const catDiff = Math.round(((topCategory.total - priorMatch.total) / priorMatch.total) * 100);
      if (catDiff >= 15) {
        insights.push({
          type: 'neutral',
          title: `${topCategory.category} Spending`,
          message: `You spent ${catDiff}% more on ${topCategory.category} this month than last month.`,
        });
      }
    }
  }

  // 3. Budget Pacing Insight
  if (budgetAmount > 0) {
    if (budgetUsagePercent >= 100) {
      insights.push({
        type: 'danger',
        title: 'Budget Limit Reached',
        message: `You have reached 100% of your allocated monthly spending budget with ${daysRemainingInMonth} days remaining.`,
      });
    } else if (budgetUsagePercent >= 80) {
      insights.push({
        type: 'warning',
        title: 'Approaching Monthly Budget',
        message: `You have consumed ${budgetUsagePercent}% of your monthly budget with ${daysRemainingInMonth} days remaining in the month.`,
      });
    }
  }

  // 4. Savings Rate of Income
  if (monthIncome > 0 && monthNetSavings > 0) {
    const savingsRate = Math.round((monthNetSavings / monthIncome) * 100);
    insights.push({
      type: 'positive',
      title: 'Savings Rate',
      message: `You have allocated ${savingsRate}% of this month's income towards savings.`,
    });
  }

  // 5. Weekly Transaction Velocity
  if (currentWeekTxCount > 0 && priorWeekTxCount > 0) {
    if (currentWeekTxCount > priorWeekTxCount) {
      insights.push({
        type: 'neutral',
        title: 'Transaction Frequency',
        message: `You had ${currentWeekTxCount} transactions this week compared to ${priorWeekTxCount} last week.`,
      });
    }
  }

  return insights;
};

// @desc    Get aggregated dashboard data
// @route   GET /api/analytics/dashboard
// @access  Private
const getDashboardData = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const userTimezone = req.user?.timezone || 'Asia/Kolkata';
    const now = new Date();
    const month = parseInt(req.query.month, 10) || now.getMonth() + 1;
    const year = parseInt(req.query.year, 10) || now.getFullYear();

    const { startOfMonth, endOfMonth } = getMonthBoundaries(year, month, userTimezone);

    // Prior month for comparisons
    const priorMonth = month === 1 ? 12 : month - 1;
    const priorYear = month === 1 ? year - 1 : year;
    const { startOfMonth: startOfPriorMonth, endOfMonth: endOfPriorMonth } = getMonthBoundaries(
      priorYear,
      priorMonth,
      userTimezone
    );

    // Weekly date ranges for transaction velocity
    const today = new Date();
    const startOfCurrentWeek = new Date(today);
    startOfCurrentWeek.setDate(today.getDate() - 7);
    const startOfPriorWeek = new Date(today);
    startOfPriorWeek.setDate(today.getDate() - 14);

    // 1. Overall Totals (All-time and Savings)
    const [allTimeIncome, allTimeExpense, savingsSummary] = await Promise.all([
      Income.aggregate([
        { $match: { userId, isDeleted: { $ne: true } } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      Expense.aggregate([
        { $match: { userId, isDeleted: { $ne: true } } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      calculateUserSavingsBalance(userId),
    ]);

    const totalIncomeAllTime = allTimeIncome.length > 0 ? allTimeIncome[0].total : 0;
    const totalExpensesAllTime = allTimeExpense.length > 0 ? allTimeExpense[0].total : 0;
    const totalSavingsBalance = savingsSummary.balance; // Total Savings Deposits - Total Savings Withdrawals

    // 2. Monthly Metrics for Selected Month
    const [
      monthlyExpenseAgg,
      priorMonthlyExpenseAgg,
      monthlyIncomeAgg,
      monthlySavingsAgg,
      budgetDoc,
      currentWeekExpenses,
      priorWeekExpenses,
    ] = await Promise.all([
      Expense.aggregate([
        { $match: { userId, isDeleted: { $ne: true }, date: { $gte: startOfMonth, $lte: endOfMonth } } },
        { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
      ]),
      Expense.aggregate([
        { $match: { userId, isDeleted: { $ne: true }, date: { $gte: startOfPriorMonth, $lte: endOfPriorMonth } } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      Income.aggregate([
        { $match: { userId, isDeleted: { $ne: true }, date: { $gte: startOfMonth, $lte: endOfMonth } } },
        { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
      ]),
      Savings.aggregate([
        { $match: { userId, date: { $gte: startOfMonth, $lte: endOfMonth } } },
        {
          $group: {
            _id: null,
            deposits: { $sum: { $cond: [{ $eq: ['$type', 'deposit'] }, '$amount', 0] } },
            withdrawals: { $sum: { $cond: [{ $eq: ['$type', 'withdrawal'] }, '$amount', 0] } },
          },
        },
      ]),
      Budget.findOne({ userId, month, year }),
      Expense.countDocuments({
        userId,
        isDeleted: { $ne: true },
        date: { $gte: startOfCurrentWeek, $lte: today },
      }),
      Expense.countDocuments({
        userId,
        isDeleted: { $ne: true },
        date: { $gte: startOfPriorWeek, $lt: startOfCurrentWeek },
      }),
    ]);

    const monthExpensesPaise = monthlyExpenseAgg.length > 0 ? toPaise(monthlyExpenseAgg[0].total) : 0;
    const priorMonthExpensesPaise = priorMonthlyExpenseAgg.length > 0 ? toPaise(priorMonthlyExpenseAgg[0].total) : 0;
    const monthExpensesCount = monthlyExpenseAgg.length > 0 ? monthlyExpenseAgg[0].count : 0;
    const monthIncomePaise = monthlyIncomeAgg.length > 0 ? toPaise(monthlyIncomeAgg[0].total) : 0;
    const monthSavingsDepositsPaise = monthlySavingsAgg.length > 0 ? toPaise(monthlySavingsAgg[0].deposits) : 0;
    const monthSavingsWithdrawalsPaise = monthlySavingsAgg.length > 0 ? toPaise(monthlySavingsAgg[0].withdrawals) : 0;

    const monthExpenses = fromPaise(monthExpensesPaise);
    const priorMonthExpenses = fromPaise(priorMonthExpensesPaise);
    const monthIncome = fromPaise(monthIncomePaise);
    const monthSavingsDeposits = fromPaise(monthSavingsDepositsPaise);
    const monthSavingsWithdrawals = fromPaise(monthSavingsWithdrawalsPaise);
    // Preserve authentic signed net savings (negative if monthly withdrawals exceed deposits)
    const monthNetSavings = fromPaise(monthSavingsDepositsPaise - monthSavingsWithdrawalsPaise);

    // Available Balance for the selected month: Monthly Income − Monthly Expenses
    // Savings has absolutely no impact on Available Balance. Never clamped to 0.
    const availableBalance = fromPaise(monthIncomePaise - monthExpensesPaise);

    const budgetAmountPaise = budgetDoc ? toPaise(budgetDoc.amount) : 0;
    const budgetAmount = fromPaise(budgetAmountPaise);
    // Preserve signed remainingBudget (negative when spending exceeds budget)
    const remainingBudget = fromPaise(budgetAmountPaise - monthExpensesPaise);
    const budgetUsagePercent = budgetAmountPaise > 0 ? Math.round((monthExpensesPaise / budgetAmountPaise) * 1000) / 10 : 0;

    // 3. Category Breakdown for the Selected Month & Prior Month
    const [categoryBreakdown, priorCategoryBreakdown] = await Promise.all([
      Expense.aggregate([
        { $match: { userId, isDeleted: { $ne: true }, date: { $gte: startOfMonth, $lte: endOfMonth } } },
        { $group: { _id: '$category', total: { $sum: '$amount' }, count: { $sum: 1 } } },
        { $sort: { total: -1 } },
      ]),
      Expense.aggregate([
        { $match: { userId, isDeleted: { $ne: true }, date: { $gte: startOfPriorMonth, $lte: endOfPriorMonth } } },
        { $group: { _id: '$category', total: { $sum: '$amount' }, count: { $sum: 1 } } },
      ]),
    ]);

    const formattedCategoryBreakdown = categoryBreakdown.map((c) => ({
      category: c._id,
      amount: c.total,
      count: c.count,
      percentage: monthExpenses > 0 ? Math.round((c.total / monthExpenses) * 1000) / 10 : 0,
    }));

    // 4. Last 6 Months Spending & Income Trend
    const sixMonthsAgo = new Date(year, month - 6, 1);
    const [monthlyExpenseTrends, monthlyIncomeTrends] = await Promise.all([
      Expense.aggregate([
        { $match: { userId, isDeleted: { $ne: true }, date: { $gte: sixMonthsAgo, $lte: endOfMonth } } },
        {
          $group: {
            _id: {
              y: { $year: { date: '$date', timezone: userTimezone } },
              m: { $month: { date: '$date', timezone: userTimezone } },
            },
            total: { $sum: '$amount' },
          },
        },
      ]),
      Income.aggregate([
        { $match: { userId, isDeleted: { $ne: true }, date: { $gte: sixMonthsAgo, $lte: endOfMonth } } },
        {
          $group: {
            _id: {
              y: { $year: { date: '$date', timezone: userTimezone } },
              m: { $month: { date: '$date', timezone: userTimezone } },
            },
            total: { $sum: '$amount' },
          },
        },
      ]),
    ]);

    const trends = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(year, month - 1 - i, 1);
      const mNum = d.getMonth() + 1;
      const yNum = d.getFullYear();

      const exp = monthlyExpenseTrends.find((item) => item._id.y === yNum && item._id.m === mNum);
      const inc = monthlyIncomeTrends.find((item) => item._id.y === yNum && item._id.m === mNum);

      trends.push({
        monthName: `${MONTH_NAMES[mNum - 1]} ${yNum !== year ? yNum : ''}`.trim(),
        month: mNum,
        year: yNum,
        expense: exp ? exp.total : 0,
        income: inc ? inc.total : 0,
      });
    }

    // 5. Recent Transactions
    const [recentExpenses, recentIncomes, recentSavings] = await Promise.all([
      Expense.find({ userId, isDeleted: { $ne: true } }).sort({ date: -1 }).limit(5).lean(),
      Income.find({ userId, isDeleted: { $ne: true } }).sort({ date: -1 }).limit(5).lean(),
      Savings.find({ userId }).populate('goalId', 'name').sort({ date: -1 }).limit(5).lean(),
    ]);

    const combinedRecent = [
      ...recentExpenses.map((item) => ({
        _id: item._id,
        title: item.title,
        amount: item.amount,
        category: item.category,
        date: item.date,
        type: 'expense',
        paymentMethod: item.paymentMethod,
        notes: item.notes,
      })),
      ...recentIncomes.map((item) => ({
        _id: item._id,
        title: item.title,
        amount: item.amount,
        category: item.category,
        date: item.date,
        type: 'income',
        notes: item.notes,
      })),
      ...recentSavings.map((item) => ({
        _id: item._id,
        title: item.note || (item.type === 'deposit' ? 'Savings Deposit' : 'Savings Withdrawal'),
        amount: item.amount,
        category: item.goalId ? item.goalId.name : 'General Savings',
        date: item.date,
        type: 'savings',
        savingsType: item.type,
      })),
    ]
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .slice(0, 7);

    // 6. Savings Goals (if any exist)
    const goals = await SavingsGoal.find({ userId }).sort({ status: 1, createdAt: -1 }).limit(4);

    // 7. Non-AI Actionable Insights
    const totalDaysInMonth = new Date(year, month, 0).getDate();
    const daysRemainingInMonth = Math.max(0, totalDaysInMonth - today.getDate());

    const insights = generateFinancialInsights({
      monthExpenses,
      priorMonthExpenses,
      monthIncome,
      monthNetSavings,
      budgetAmount,
      budgetUsagePercent,
      categoryBreakdown: formattedCategoryBreakdown,
      priorCategoryBreakdown,
      currentWeekTxCount: currentWeekExpenses,
      priorWeekTxCount: priorWeekExpenses,
      daysRemainingInMonth,
    });

    // Fetch opening balance for informational display only (NOT used in availableBalance calc)
    const userDoc = await User.findById(userId).select('openingBalance');
    const openingBalance = userDoc?.openingBalance || 0;

    res.status(200).json({
      success: true,
      selectedMonth: month,
      selectedYear: year,
      balances: {
        availableBalance,         // Monthly Income − Monthly Expenses (savings has ZERO impact)
        totalSavingsBalance,       // All-time Deposits − All-time Withdrawals (independent)
        openingBalance,            // Informational only — NOT part of availableBalance formula
        totalIncomeAllTime,
        totalExpensesAllTime,
      },
      monthlySummary: {
        income: monthIncome,
        expenses: monthExpenses,
        netSavings: monthNetSavings,
        savingsDeposits: monthSavingsDeposits,
        savingsWithdrawals: monthSavingsWithdrawals,
        expensesCount: monthExpensesCount,
        budget: budgetAmount,
        remainingBudget,
        budgetUsagePercent,
        isNearBudget: budgetAmount > 0 && budgetUsagePercent >= 80 && budgetUsagePercent < 100,
        isOverBudget: budgetAmount > 0 && monthExpenses > budgetAmount,
      },
      categoryBreakdown: formattedCategoryBreakdown,
      trends,
      recentTransactions: combinedRecent,
      goals: goals.map((g) => ({
        _id: g._id,
        name: g.name,
        targetAmount: g.targetAmount,
        currentAmount: g.currentAmount,
        progressPercentage: Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 1000) / 10),
        status: g.status,
        category: g.category,
        icon: g.icon,
      })),
      hasGoals: goals.length > 0,
      insights,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get detailed analytics
// @route   GET /api/analytics/detailed
// @access  Private
const getDetailedAnalytics = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const userTimezone = req.user?.timezone || 'Asia/Kolkata';
    const now = new Date();
    const zonedNow = getZonedDateParts(now, userTimezone);
    const month = parseInt(req.query.month, 10) || zonedNow.month;
    const year = parseInt(req.query.year, 10) || zonedNow.year;

    const { startOfMonth, endOfMonth } = getMonthBoundaries(year, month, userTimezone);

    const priorMonth = month === 1 ? 12 : month - 1;
    const priorYear = month === 1 ? year - 1 : year;
    const { startOfMonth: startOfPriorMonth, endOfMonth: endOfPriorMonth } = getMonthBoundaries(
      priorYear,
      priorMonth,
      userTimezone
    );

    const [
      currentMonthExp,
      priorMonthExp,
      currentMonthInc,
      priorMonthInc,
      currentMonthSav,
      priorMonthSav,
    ] = await Promise.all([
      Expense.aggregate([
        { $match: { userId, isDeleted: { $ne: true }, date: { $gte: startOfMonth, $lte: endOfMonth } } },
        { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
      ]),
      Expense.aggregate([
        { $match: { userId, isDeleted: { $ne: true }, date: { $gte: startOfPriorMonth, $lte: endOfPriorMonth } } },
        { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
      ]),
      Income.aggregate([
        { $match: { userId, isDeleted: { $ne: true }, date: { $gte: startOfMonth, $lte: endOfMonth } } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      Income.aggregate([
        { $match: { userId, isDeleted: { $ne: true }, date: { $gte: startOfPriorMonth, $lte: endOfPriorMonth } } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      Savings.aggregate([
        { $match: { userId, date: { $gte: startOfMonth, $lte: endOfMonth } } },
        {
          $group: {
            _id: null,
            deposits: { $sum: { $cond: [{ $eq: ['$type', 'deposit'] }, '$amount', 0] } },
          },
        },
      ]),
      Savings.aggregate([
        { $match: { userId, date: { $gte: startOfPriorMonth, $lte: endOfPriorMonth } } },
        {
          $group: {
            _id: null,
            deposits: { $sum: { $cond: [{ $eq: ['$type', 'deposit'] }, '$amount', 0] } },
          },
        },
      ]),
    ]);

    const curExp = currentMonthExp.length > 0 ? fromPaise(toPaise(currentMonthExp[0].total)) : 0;
    const prvExp = priorMonthExp.length > 0 ? fromPaise(toPaise(priorMonthExp[0].total)) : 0;
    const curInc = currentMonthInc.length > 0 ? fromPaise(toPaise(currentMonthInc[0].total)) : 0;
    const prvInc = priorMonthInc.length > 0 ? fromPaise(toPaise(priorMonthInc[0].total)) : 0;
    const curSav = currentMonthSav.length > 0 ? fromPaise(toPaise(currentMonthSav[0].deposits)) : 0;
    const prvSav = priorMonthSav.length > 0 ? fromPaise(toPaise(priorMonthSav[0].deposits)) : 0;

    const expChange = prvExp > 0 ? Math.round(((curExp - prvExp) / prvExp) * 1000) / 10 : 0;
    const incChange = prvInc > 0 ? Math.round(((curInc - prvInc) / prvInc) * 1000) / 10 : 0;
    const savChange = prvSav > 0 ? Math.round(((curSav - prvSav) / prvSav) * 1000) / 10 : 0;

    const twelveMonthsAgo = new Date(year, month - 12, 1);
    const [yearlyExpenses, yearlyIncomes, yearlySavings] = await Promise.all([
      Expense.aggregate([
        { $match: { userId, isDeleted: { $ne: true }, date: { $gte: twelveMonthsAgo, $lte: endOfMonth } } },
        {
          $group: {
            _id: { y: { $year: '$date' }, m: { $month: '$date' } },
            total: { $sum: '$amount' },
          },
        },
      ]),
      Income.aggregate([
        { $match: { userId, isDeleted: { $ne: true }, date: { $gte: twelveMonthsAgo, $lte: endOfMonth } } },
        {
          $group: {
            _id: { y: { $year: '$date' }, m: { $month: '$date' } },
            total: { $sum: '$amount' },
          },
        },
      ]),
      Savings.aggregate([
        { $match: { userId, date: { $gte: twelveMonthsAgo, $lte: endOfMonth } } },
        {
          $group: {
            _id: { y: { $year: '$date' }, m: { $month: '$date' } },
            total: { $sum: { $cond: [{ $eq: ['$type', 'deposit'] }, '$amount', 0] } },
          },
        },
      ]),
    ]);

    const monthlyTrends = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(year, month - 1 - i, 1);
      const mNum = d.getMonth() + 1;
      const yNum = d.getFullYear();

      const exp = yearlyExpenses.find((x) => x._id.y === yNum && x._id.m === mNum);
      const inc = yearlyIncomes.find((x) => x._id.y === yNum && x._id.m === mNum);
      const sav = yearlySavings.find((x) => x._id.y === yNum && x._id.m === mNum);

      monthlyTrends.push({
        label: `${MONTH_NAMES[mNum - 1]} '${String(yNum).slice(2)}`,
        month: mNum,
        year: yNum,
        expense: exp ? exp.total : 0,
        income: inc ? inc.total : 0,
        savings: sav ? sav.total : 0,
      });
    }

    const [categories, paymentMethods] = await Promise.all([
      Expense.aggregate([
        { $match: { userId, isDeleted: { $ne: true }, date: { $gte: startOfMonth, $lte: endOfMonth } } },
        { $group: { _id: '$category', total: { $sum: '$amount' }, count: { $sum: 1 } } },
        { $sort: { total: -1 } },
      ]),
      Expense.aggregate([
        { $match: { userId, isDeleted: { $ne: true }, date: { $gte: startOfMonth, $lte: endOfMonth } } },
        { $group: { _id: '$paymentMethod', total: { $sum: '$amount' }, count: { $sum: 1 } } },
        { $sort: { total: -1 } },
      ]),
    ]);

    const goals = await SavingsGoal.find({ userId });

    res.status(200).json({
      success: true,
      month,
      year,
      comparison: {
        current: { expense: curExp, income: curInc, savings: curSav },
        prior: { expense: prvExp, income: prvInc, savings: prvSav },
        changes: {
          expensePercent: expChange,
          incomePercent: incChange,
          savingsPercent: savChange,
        },
      },
      monthlyTrends,
      categoryBreakdown: categories.map((c) => ({
        category: c._id,
        amount: c.total,
        count: c.count,
        percentage: curExp > 0 ? Math.round((c.total / curExp) * 1000) / 10 : 0,
      })),
      paymentMethodBreakdown: paymentMethods.map((p) => ({
        paymentMethod: p._id,
        amount: p.total,
        count: p.count,
        percentage: curExp > 0 ? Math.round((p.total / curExp) * 1000) / 10 : 0,
      })),
      hasGoals: goals.length > 0,
      goals: goals.map((g) => ({
        _id: g._id,
        name: g.name,
        targetAmount: g.targetAmount,
        currentAmount: g.currentAmount,
        progress: Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 1000) / 10),
        status: g.status,
      })),
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getDashboardData,
  getDetailedAnalytics,
};
