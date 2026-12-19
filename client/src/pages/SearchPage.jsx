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
          <Search className="w-6 h-6 text-[var(--color-primary)]" />
          <span>Advanced Search & Query</span>
        </h1>
        <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
          Filter by amount range, calendar dates, instrument and category across all records
        </p>
      </div>

      {/* Filter Box */}
      <div className="p-4 sm:p-5 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border-subtle)] shadow-sm space-y-3.5">
        {/* Search bar */}
        <form onSubmit={handleSearchSubmit} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-[var(--color-text-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search across titles, notes, and recipients..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg pl-8 pr-3 py-2 text-xs sm:text-sm text-white placeholder-[var(--color-text-subtle)] focus:outline-none focus:border-[var(--color-primary)]"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--color-primary-text)] font-semibold text-xs transition-colors active:scale-95 shadow-sm"
          >
            Search
          </button>
        </form>

        {/* Type pills */}
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[11px] text-[var(--color-text-muted)] font-semibold uppercase tracking-wider mr-1">Type:</span>
          {TRANSACTION_TYPES.map((t) => (
            <button
              key={t.id}
              onClick={() => {
                setType(t.id);
                setPage(1);
              }}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                type === t.id
                  ? 'bg-[var(--color-primary)] text-[var(--color-primary-text)]'
                  : 'bg-[var(--color-bg)] text-[var(--color-text-muted)] hover:text-white border border-[var(--color-border-subtle)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Detailed Filters Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t border-[var(--color-border-subtle)]">
          {/* Category */}
          <div>
            <label className="block text-[10px] font-semibold text-[var(--color-text-muted)] uppercase mb-1">Category</label>
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-2.5 py-1.5 text-xs text-[var(--color-text)] focus:outline-none focus:border-[var(--color-primary)] cursor-pointer"
            >
              <option value="All" className="bg-[var(--color-surface)]">All Categories</option>
              {categories.map((c) => (
                <option key={c} value={c} className="bg-[var(--color-surface)]">
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* Amount Range */}
          <div>
            <label className="block text-[10px] font-semibold text-[var(--color-text-muted)] uppercase mb-1">
              Amount ({currency})
            </label>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                placeholder="Min"
                value={minAmount}
                onChange={(e) => setMinAmount(e.target.value)}
                onBlur={fetchResults}
                className="w-1/2 bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[var(--color-primary)]"
              />
              <span className="text-[var(--color-text-subtle)] text-xs">-</span>
              <input
                type="number"
                placeholder="Max"
                value={maxAmount}
                onChange={(e) => setMaxAmount(e.target.value)}
                onBlur={fetchResults}
                className="w-1/2 bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[var(--color-primary)]"
              />
            </div>
          </div>

          {/* Date Range */}
          <div>
            <label className="block text-[10px] font-semibold text-[var(--color-text-muted)] uppercase mb-1">Date Range</label>
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setPage(1);
                }}
                className="w-1/2 bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-2 py-1.5 text-[11px] text-white focus:outline-none focus:border-[var(--color-primary)]"
              />
              <span className="text-[var(--color-text-subtle)] text-xs">to</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setPage(1);
                }}
                className="w-1/2 bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-2 py-1.5 text-[11px] text-white focus:outline-none focus:border-[var(--color-primary)]"
              />
            </div>
          </div>

          {/* Sort By & Direction */}
          <div>
            <label className="block text-[10px] font-semibold text-[var(--color-text-muted)] uppercase mb-1">Sort Order</label>
            <div className="flex items-center gap-1.5">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="flex-1 bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-2.5 py-1.5 text-xs text-[var(--color-text)] focus:outline-none focus:border-[var(--color-primary)] cursor-pointer"
              >
                <option value="date" className="bg-[var(--color-surface)]">Date</option>
                <option value="amount" className="bg-[var(--color-surface)]">Amount</option>
                <option value="title" className="bg-[var(--color-surface)]">Title</option>
              </select>
              <button
                type="button"
                onClick={() => setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')}
                className="px-2.5 py-1.5 rounded-lg bg-[var(--color-bg)] border border-[var(--color-border-muted)] text-[var(--color-text-muted)] hover:text-white"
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
            className="text-[11px] text-[var(--color-text-muted)] hover:text-white flex items-center gap-1 transition-colors"
          >
            <X className="w-3 h-3" />
            <span>Reset Filters</span>
          </button>
        </div>
      </div>

      {/* Results Telemetry Header */}
      <div className="flex items-center justify-between text-xs text-[var(--color-text-muted)] px-1">
        <span>Found {totalCount} matching record(s)</span>
        <span>
          Net filtered cash flow:{' '}
          <strong className={netCashFlow >= 0 ? 'text-[var(--color-success)]' : 'text-[var(--color-expense)]'}>
            {formatMoney(netCashFlow, currency)}
          </strong>
        </span>
      </div>

      {/* Results List */}
      <div className="p-4 sm:p-5 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border-subtle)] shadow-sm">
        {loading ? (
          <div className="p-12 flex justify-center text-[var(--color-text-muted)]">
            <Loader2 className="w-6 h-6 text-[var(--color-primary)] animate-spin" />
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
          <div className="divide-y divide-[var(--color-border-subtle)]">
            {transactions.map((tx) => {
              const isExpense = tx.type === 'expense';
              const isIncome = tx.type === 'income';

              return (
                <div
                  key={`${tx.type}-${tx._id}`}
                  className="py-3 flex items-center justify-between hover:bg-[var(--color-bg)] px-2 rounded-lg transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border ${
                        isIncome
                          ? 'bg-[var(--color-success-bg)] text-[var(--color-success)] border-[var(--color-success)]/20'
                          : isExpense
                          ? 'bg-[var(--color-danger-bg)] text-[var(--color-expense)] border-[var(--color-expense)]/20'
                          : 'bg-[var(--color-savings-bg)] text-[var(--color-savings)] border-[var(--color-savings)]/20'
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
                      <p className="text-[10px] text-[var(--color-text-muted)]">
                        {tx.category} • {formatDate(tx.date)} {tx.paymentMethod ? `• ${tx.paymentMethod}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span
                      className={`text-xs sm:text-sm font-bold ${
                        isIncome ? 'text-[var(--color-success)]' : isExpense ? 'text-[var(--color-expense)]' : 'text-[var(--color-savings)]'
                      }`}
                    >
                      {isIncome ? '+' : isExpense ? '-' : ''} {formatMoney(tx.amount, currency)}
                    </span>
                    <p className="text-[10px] text-[var(--color-text-muted)] capitalize">{tx.type}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-2 pt-4 border-t border-[var(--color-border-subtle)] mt-3">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="px-2.5 py-1 rounded bg-[var(--color-bg)] text-xs font-semibold text-[var(--color-text-muted)] disabled:opacity-40"
            >
              Previous
            </button>
            <span className="text-xs text-[var(--color-text-muted)]">
              Page {page} of {totalPages}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="px-2.5 py-1 rounded bg-[var(--color-bg)] text-xs font-semibold text-[var(--color-text-muted)] disabled:opacity-40"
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
