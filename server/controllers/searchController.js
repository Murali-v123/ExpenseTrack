const { Expense } = require('../models/Expense');
const { Income } = require('../models/Income');
const { Savings } = require('../models/Savings');
const { escapeRegex, parseValidDate, validateAmount, toPaise, fromPaise } = require('../utils/money');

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

    // Sanitize search string (Phase 2.4: prevent regex injection & ReDoS)
    const sanitizedQ = typeof q === 'string' && q.trim().length > 0 ? escapeRegex(q.trim().slice(0, 100)) : null;

    // Validate date filters (Phase 2.6)
    const validStartDate = parseValidDate(startDate);
    const validEndDate = parseValidDate(endDate);

    // Validate amount boundaries (Phase 2.2)
    let minAmtVal = null;
    let maxAmtVal = null;
    if (minAmount !== undefined && minAmount !== '') {
      const v = validateAmount(minAmount, { allowZero: true });
      if (v.valid) minAmtVal = v.amount;
    }
    if (maxAmount !== undefined && maxAmount !== '') {
      const v = validateAmount(maxAmount, { allowZero: true });
      if (v.valid) maxAmtVal = v.amount;
    }

    // Common query builder helper
    const buildQuery = (isExpenseOrIncome = true) => {
      const query = { userId };
      if (isExpenseOrIncome) {
        query.isDeleted = { $ne: true };
      }

      if (sanitizedQ) {
        query.$or = [
          { title: { $regex: sanitizedQ, $options: 'i' } },
          { notes: { $regex: sanitizedQ, $options: 'i' } },
        ];
      }

      if (category && category !== 'All' && typeof category === 'string') {
        query.category = category.trim();
      }

      if (minAmtVal !== null || maxAmtVal !== null) {
        query.amount = {};
        if (minAmtVal !== null) query.amount.$gte = minAmtVal;
        if (maxAmtVal !== null) query.amount.$lte = maxAmtVal;
      }

      if (validStartDate || validEndDate) {
        query.date = {};
        if (validStartDate) query.date.$gte = validStartDate;
        if (validEndDate) {
          const end = new Date(validEndDate);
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
      if (paymentMethod && paymentMethod !== 'All' && typeof paymentMethod === 'string') {
        expQuery.paymentMethod = paymentMethod.trim();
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
      if (sanitizedQ) {
        savQuery.note = { $regex: sanitizedQ, $options: 'i' };
      }
      if (minAmtVal !== null || maxAmtVal !== null) {
        savQuery.amount = {};
        if (minAmtVal !== null) savQuery.amount.$gte = minAmtVal;
        if (maxAmtVal !== null) savQuery.amount.$lte = maxAmtVal;
      }
      if (validStartDate || validEndDate) {
        savQuery.date = {};
        if (validStartDate) savQuery.date.$gte = validStartDate;
        if (validEndDate) {
          const end = new Date(validEndDate);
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
      return (new Date(a.date) - new Date(b.date)) * dir;
    });

    const totalCount = allTransactions.length;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 30));
    const skip = (pageNum - 1) * limitNum;
    const paginated = allTransactions.slice(skip, skip + limitNum);

    const totalFilteredPaise = allTransactions.reduce((sum, item) => {
      if (item.type === 'income') return sum + toPaise(item.amount);
      if (item.type === 'expense') return sum - toPaise(item.amount);
      return sum;
    }, 0);

    res.status(200).json({
      success: true,
      totalCount,
      totalPages: Math.ceil(totalCount / limitNum),
      currentPage: pageNum,
      netCashFlow: fromPaise(totalFilteredPaise),
      transactions: paginated,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  searchTransactions,
};
