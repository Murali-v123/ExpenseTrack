const { Expense } = require('../models/Expense');
const { Income } = require('../models/Income');
const { Savings } = require('../models/Savings');

// @desc    Unified advanced search and filter across all transactions
// @route   GET /api/search
// @access  Private
const searchTransactions = async (req, res, next) => {
  try {
    const {
      q,
      type = 'all', // 'all' | 'expense' | 'income' | 'savings'
      category,
      paymentMethod,
      minAmount,
      maxAmount,
      startDate,
      endDate,
      sortBy = 'date',
      sortOrder = 'desc',
      page = 1,
      limit = 30,
    } = req.query;

    const userId = req.user._id;

    // Common query builder helper
    const buildQuery = (isExpenseOrIncome = true) => {
      const query = { userId };
      if (isExpenseOrIncome) {
        query.isDeleted = { $ne: true };
      }

      if (q && q.trim()) {
        query.$or = [
          { title: { $regex: q.trim(), $options: 'i' } },
          { notes: { $regex: q.trim(), $options: 'i' } },
        ];
      }

      if (category && category !== 'All') {
        query.category = category;
      }

      if (minAmount || maxAmount) {
        query.amount = {};
        if (minAmount) query.amount.$gte = Number(minAmount);
        if (maxAmount) query.amount.$lte = Number(maxAmount);
      }

      if (startDate || endDate) {
        query.date = {};
        if (startDate) query.date.$gte = new Date(startDate);
        if (endDate) {
          const end = new Date(endDate);
          end.setHours(23, 59, 59, 999);
          query.date.$lte = end;
        }
      }

      return query;
    };

    let expenseResults = [];
    let incomeResults = [];
    let savingsResults = [];

    // Query expenses if type is 'all' or 'expense'
    if (type === 'all' || type === 'expense') {
      const expQuery = buildQuery(true);
      if (paymentMethod && paymentMethod !== 'All') {
        expQuery.paymentMethod = paymentMethod;
      }
      expenseResults = await Expense.find(expQuery).lean();
      expenseResults = expenseResults.map((e) => ({
        ...e,
        type: 'expense',
      }));
    }

    // Query income if type is 'all' or 'income'
    if ((type === 'all' || type === 'income') && (!paymentMethod || paymentMethod === 'All')) {
      const incQuery = buildQuery(true);
      incomeResults = await Income.find(incQuery).lean();
      incomeResults = incomeResults.map((i) => ({
        ...i,
        type: 'income',
        paymentMethod: 'N/A',
      }));
    }

    // Query savings if type is 'all' or 'savings'
    if ((type === 'all' || type === 'savings') && (!paymentMethod || paymentMethod === 'All')) {
      const savQuery = { userId };
      if (q && q.trim()) {
        savQuery.note = { $regex: q.trim(), $options: 'i' };
      }
      if (minAmount || maxAmount) {
        savQuery.amount = {};
        if (minAmount) savQuery.amount.$gte = Number(minAmount);
        if (maxAmount) savQuery.amount.$lte = Number(maxAmount);
      }
      if (startDate || endDate) {
        savQuery.date = {};
        if (startDate) savQuery.date.$gte = new Date(startDate);
        if (endDate) {
          const end = new Date(endDate);
          end.setHours(23, 59, 59, 999);
          savQuery.date.$lte = end;
        }
      }

      savingsResults = await Savings.find(savQuery).populate('goalId', 'name').lean();
      savingsResults = savingsResults.map((s) => ({
        _id: s._id,
        userId: s.userId,
        title: s.note || (s.type === 'deposit' ? 'Savings Deposit' : 'Savings Withdrawal'),
        amount: s.amount,
        category: s.goalId?.name || 'General Savings',
        paymentMethod: 'Internal Transfer',
        date: s.date,
        type: 'savings',
        savingsType: s.type,
      }));
    }

    // Combine and sort
    let allTransactions = [...expenseResults, ...incomeResults, ...savingsResults];

    const dir = sortOrder === 'asc' ? 1 : -1;
    allTransactions.sort((a, b) => {
      if (sortBy === 'amount') {
        return (a.amount - b.amount) * dir;
      }
      if (sortBy === 'title') {
        return (a.title || '').localeCompare(b.title || '') * dir;
      }
      // default: date
      return (new Date(a.date) - new Date(b.date)) * dir;
    });

    const totalCount = allTransactions.length;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10) || 30));
    const skip = (pageNum - 1) * limitNum;
    const paginated = allTransactions.slice(skip, skip + limitNum);

    // Compute totals for current filtered set
    const totalFilteredAmount = allTransactions.reduce((sum, item) => {
      if (item.type === 'income') return sum + item.amount;
      if (item.type === 'expense') return sum - item.amount;
      return sum;
    }, 0);

    res.status(200).json({
      success: true,
      totalCount,
      totalPages: Math.ceil(totalCount / limitNum),
      currentPage: pageNum,
      netCashFlow: totalFilteredAmount,
      transactions: paginated,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  searchTransactions,
};
