import React, { useState, useEffect } from 'react';
import {
  Search,
  Filter,
  X,
  ArrowUpDown,
  ArrowUpRight,
  ArrowDownLeft,
  PiggyBank,
  Calendar,
  CreditCard,
  Loader2,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { usePrivacy } from '../context/PrivacyContext';
import { formatDate } from '../utils/currency';
import EmptyState from '../components/common/EmptyState';

const TRANSACTION_TYPES = [
  { id: 'all', label: 'All Records' },
  { id: 'expense', label: 'Expenses' },
  { id: 'income', label: 'Income' },
  { id: 'savings', label: 'Savings' },
];

const SearchPage = () => {
  const { user } = useAuth();
  const currency = user?.currency || 'INR';
  const { formatMoney } = usePrivacy();

  const [loading, setLoading] = useState(false);
  const [transactions, setTransactions] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [netCashFlow, setNetCashFlow] = useState(0);

  // Filters state
  const [q, setQ] = useState('');
  const [type, setType] = useState('all');
  const [category, setCategory] = useState('All');
  const [paymentMethod, setPaymentMethod] = useState('All');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sortBy, setSortBy] = useState('date');
  const [sortOrder, setSortOrder] = useState('desc');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [categories, setCategories] = useState([]);

  useEffect(() => {
    api.get('/categories')
      .then(({ data }) => {
        const set = new Set([...(data.expenseCategories || []), ...(data.incomeCategories || [])]);
        setCategories(Array.from(set));
      })
      .catch(() => {});
  }, []);

  const fetchResults = async () => {
    try {
      setLoading(true);
      const { data } = await api.get('/search', {
        params: {
          q: q.trim() || undefined,
          type,
          category: category !== 'All' ? category : undefined,
          paymentMethod: paymentMethod !== 'All' ? paymentMethod : undefined,
          minAmount: minAmount || undefined,
          maxAmount: maxAmount || undefined,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          sortBy,
          sortOrder,
          page,
          limit: 30,
        },
      });

      setTransactions(data.transactions || []);
      setTotalCount(data.totalCount || 0);
      setTotalPages(data.totalPages || 1);
      setNetCashFlow(data.netCashFlow || 0);
    } catch (err) {
      console.error('Failed to search records:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchResults();
  }, [type, category, paymentMethod, sortBy, sortOrder, page]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    fetchResults();
  };

  const handleClearFilters = () => {
    setQ('');
    setType('all');
    setCategory('All');
    setPaymentMethod('All');
    setMinAmount('');
    setMaxAmount('');
    setStartDate('');
    setEndDate('');
    setSortBy('date');
    setSortOrder('desc');
    setPage(1);
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight flex items-center gap-2">
          <Search className="w-6 h-6 text-[#10b981]" />
          <span>Advanced Search & Query</span>
        </h1>
        <p className="text-xs text-[#9ca3af] mt-0.5">
          Filter by amount range, calendar dates, instrument and category across all records
        </p>
      </div>

      {/* Filter Box */}
      <div className="p-4 sm:p-5 rounded-xl bg-[#1a1a1a] border border-[#262626] shadow-sm space-y-3.5">
        {/* Search bar */}
        <form onSubmit={handleSearchSubmit} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-[#6b7280] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search across titles, notes, and recipients..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="w-full bg-[#141414] border border-[#7a7a7a] rounded-lg pl-8 pr-3 py-2 text-xs sm:text-sm text-white placeholder-[#6b7280] focus:outline-none focus:border-[#10b981]"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-[#10b981] hover:bg-[#34d399] text-[#0b1f17] font-semibold text-xs transition-colors active:scale-95 shadow-sm"
          >
            Search
          </button>
        </form>

        {/* Type pills */}
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[11px] text-[#808080] font-semibold uppercase tracking-wider mr-1">Type:</span>
          {TRANSACTION_TYPES.map((t) => (
            <button
              key={t.id}
              onClick={() => {
                setType(t.id);
                setPage(1);
              }}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                type === t.id
                  ? 'bg-[#10b981] text-[#0b1f17]'
                  : 'bg-[#141414] text-[#9ca3af] hover:text-white border border-[#262626]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Detailed Filters Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t border-[#262626]">
          {/* Category */}
          <div>
            <label className="block text-[10px] font-semibold text-[#808080] uppercase mb-1">Category</label>
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              className="w-full bg-[#141414] border border-[#7a7a7a] rounded-lg px-2.5 py-1.5 text-xs text-[#f5f5f5] focus:outline-none focus:border-[#10b981] cursor-pointer"
            >
              <option value="All" className="bg-[#1a1a1a]">All Categories</option>
              {categories.map((c) => (
                <option key={c} value={c} className="bg-[#1a1a1a]">
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* Amount Range */}
          <div>
            <label className="block text-[10px] font-semibold text-[#808080] uppercase mb-1">
              Amount ({currency})
            </label>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                placeholder="Min"
                value={minAmount}
                onChange={(e) => setMinAmount(e.target.value)}
                onBlur={fetchResults}
                className="w-1/2 bg-[#141414] border border-[#7a7a7a] rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#10b981]"
              />
              <span className="text-[#6b7280] text-xs">-</span>
              <input
                type="number"
                placeholder="Max"
                value={maxAmount}
                onChange={(e) => setMaxAmount(e.target.value)}
                onBlur={fetchResults}
                className="w-1/2 bg-[#141414] border border-[#7a7a7a] rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#10b981]"
              />
            </div>
          </div>

          {/* Date Range */}
          <div>
            <label className="block text-[10px] font-semibold text-[#808080] uppercase mb-1">Date Range</label>
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setPage(1);
                }}
                className="w-1/2 bg-[#141414] border border-[#7a7a7a] rounded-lg px-2 py-1.5 text-[11px] text-white focus:outline-none focus:border-[#10b981]"
              />
              <span className="text-[#6b7280] text-xs">to</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setPage(1);
                }}
                className="w-1/2 bg-[#141414] border border-[#7a7a7a] rounded-lg px-2 py-1.5 text-[11px] text-white focus:outline-none focus:border-[#10b981]"
              />
            </div>
          </div>

          {/* Sort By & Direction */}
          <div>
            <label className="block text-[10px] font-semibold text-[#808080] uppercase mb-1">Sort Order</label>
            <div className="flex items-center gap-1.5">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="flex-1 bg-[#141414] border border-[#7a7a7a] rounded-lg px-2.5 py-1.5 text-xs text-[#f5f5f5] focus:outline-none focus:border-[#10b981] cursor-pointer"
              >
                <option value="date" className="bg-[#1a1a1a]">Date</option>
                <option value="amount" className="bg-[#1a1a1a]">Amount</option>
                <option value="title" className="bg-[#1a1a1a]">Title</option>
              </select>
              <button
                type="button"
                onClick={() => setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')}
                className="px-2.5 py-1.5 rounded-lg bg-[#141414] border border-[#2e2e2e] text-[#9ca3af] hover:text-white"
                title="Toggle sort direction"
              >
                <ArrowUpDown className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Clear filters action */}
        <div className="flex justify-end pt-1">
          <button
            onClick={handleClearFilters}
            className="text-[11px] text-[#808080] hover:text-white flex items-center gap-1 transition-colors"
          >
            <X className="w-3 h-3" />
            <span>Reset Filters</span>
          </button>
        </div>
      </div>

      {/* Results Telemetry Header */}
      <div className="flex items-center justify-between text-xs text-[#808080] px-1">
        <span>Found {totalCount} matching record(s)</span>
        <span>
          Net filtered cash flow:{' '}
          <strong className={netCashFlow >= 0 ? 'text-[#22c55e]' : 'text-[#ef4444]'}>
            {formatMoney(netCashFlow, currency)}
          </strong>
        </span>
      </div>

      {/* Results List */}
      <div className="p-4 sm:p-5 rounded-xl bg-[#1a1a1a] border border-[#262626] shadow-sm">
        {loading ? (
          <div className="p-12 flex justify-center text-[#808080]">
            <Loader2 className="w-6 h-6 text-[#10b981] animate-spin" />
          </div>
        ) : transactions.length === 0 ? (
          <EmptyState
            icon={Search}
            title="No matching transactions"
            description="Try loosening your search terms or expanding your date and amount range."
            actionText="Clear Filters"
            onAction={handleClearFilters}
          />
        ) : (
          <div className="divide-y divide-[#262626]">
            {transactions.map((tx) => {
              const isExpense = tx.type === 'expense';
              const isIncome = tx.type === 'income';

              return (
                <div
                  key={`${tx.type}-${tx._id}`}
                  className="py-3 flex items-center justify-between hover:bg-[#141414] px-2 rounded-lg transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border ${
                        isIncome
                          ? 'bg-[#142318] text-[#22c55e] border-[#22c55e]/20'
                          : isExpense
                          ? 'bg-[#291414] text-[#ef4444] border-[#ef4444]/20'
                          : 'bg-[#141d2e] text-[#3b82f6] border-[#3b82f6]/20'
                      }`}
                    >
                      {isIncome ? (
                        <ArrowDownLeft className="w-3.5 h-3.5" />
                      ) : isExpense ? (
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      ) : (
                        <PiggyBank className="w-3.5 h-3.5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-semibold text-white truncate">{tx.title}</p>
                      <p className="text-[10px] text-[#808080]">
                        {tx.category} • {formatDate(tx.date)} {tx.paymentMethod ? `• ${tx.paymentMethod}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span
                      className={`text-xs sm:text-sm font-bold ${
                        isIncome ? 'text-[#22c55e]' : isExpense ? 'text-[#ef4444]' : 'text-[#3b82f6]'
                      }`}
                    >
                      {isIncome ? '+' : isExpense ? '-' : ''} {formatMoney(tx.amount, currency)}
                    </span>
                    <p className="text-[10px] text-[#808080] capitalize">{tx.type}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-2 pt-4 border-t border-[#262626] mt-3">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="px-2.5 py-1 rounded bg-[#141414] text-xs font-semibold text-[#9ca3af] disabled:opacity-40"
            >
              Previous
            </button>
            <span className="text-xs text-[#808080]">
              Page {page} of {totalPages}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="px-2.5 py-1 rounded bg-[#141414] text-xs font-semibold text-[#9ca3af] disabled:opacity-40"
            >
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default SearchPage;
