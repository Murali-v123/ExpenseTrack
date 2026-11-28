import React, { useState, useEffect, useCallback } from 'react';
import {
  Plus,
  Search,
  Filter,
  CreditCard,
  Trash2,
  Edit2,
  Calendar,
  AlertTriangle,
  AlertCircle,
  TrendingDown,
  ArrowUpDown,
  Loader2,
  Tag,
  ChevronDown,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { formatDate, CATEGORY_STYLES } from '../utils/currency';
import { usePrivacy } from '../context/PrivacyContext';
import { useToast } from '../context/ToastContext';
import MonthSelector from '../components/common/MonthSelector';
import StatCard from '../components/common/StatCard';
import Modal from '../components/common/Modal';
import EmptyState from '../components/common/EmptyState';
import AlertBanner from '../components/common/AlertBanner';

const PAYMENT_METHODS = [
  'Cash',
  'UPI',
  'Debit Card',
  'Credit Card',
  'Bank Transfer',
  'Other',
];

const ExpensesPage = () => {
  const { user } = useAuth();
  const currency = user?.currency || 'INR';
  const { formatMoney } = usePrivacy();
  const { showSuccess, showError, showUndo } = useToast();

  const now = new Date();
  const [selectedDate, setSelectedDate] = useState({
    month: now.getMonth() + 1,
    year: now.getFullYear(),
  });

  const [loading, setLoading] = useState(true);
  const [expenses, setExpenses] = useState([]);
  const [summary, setSummary] = useState(null);
  const [categoriesBreakdown, setCategoriesBreakdown] = useState([]);
  const [expenseCategories, setExpenseCategories] = useState([
    'Food','Groceries','Transport','Shopping','Bills',
    'Education','Entertainment','Healthcare','Subscriptions','Other',
  ]);

  // Search & Filters
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState('All');
  const [sortBy, setSortBy] = useState('date');
  const [sortOrder, setSortOrder] = useState('desc');

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [isDeleting, setIsDeleting] = useState(null);
  const [isBudgetModalOpen, setIsBudgetModalOpen] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    title: '',
    amount: '',
    category: 'Food',
    paymentMethod: 'UPI',
    date: new Date().toISOString().split('T')[0],
    notes: '',
  });
  const [budgetInput, setBudgetInput] = useState('');
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // Fetch dynamic categories from API
  useEffect(() => {
    api.get('/categories', { params: { type: 'expense' } })
      .then(({ data }) => {
        const names = (data.categories || []).map(c => c.name);
        if (names.length > 0) setExpenseCategories(names);
      })
      .catch(() => {});
  }, []);

  // Fetch summary and expenses
  const fetchData = async () => {
    try {
      setLoading(true);
      const [expRes, sumRes] = await Promise.all([
        api.get('/expenses', {
          params: {
            month: selectedDate.month,
            year: selectedDate.year,
            category: selectedCategory !== 'All' ? selectedCategory : undefined,
            paymentMethod: selectedPaymentMethod !== 'All' ? selectedPaymentMethod : undefined,
            search: search.trim() || undefined,
            sortBy,
            order: sortOrder,
          },
        }),
        api.get('/expenses/summary', {
          params: {
            month: selectedDate.month,
            year: selectedDate.year,
          },
        }),
      ]);

      setExpenses(expRes.data.expenses || []);
      setSummary(sumRes.data);
      setCategoriesBreakdown(sumRes.data.categories || []);
    } catch (err) {
      console.error('Failed to fetch expenses data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedDate, selectedCategory, selectedPaymentMethod, sortBy, sortOrder]);

  // Debounced search
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchData();
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Open modal for add
  const handleOpenAddModal = () => {
    setEditingExpense(null);
    setFormData({
      title: '',
      amount: '',
      category: expenseCategories[0] || 'Food',
      paymentMethod: 'UPI',
      date: new Date().toISOString().split('T')[0],
      notes: '',
    });
    setFormError('');
    setIsModalOpen(true);
  };

  // Open modal for edit
  const handleOpenEditModal = (expense) => {
    setEditingExpense(expense);
    setFormData({
      title: expense.title,
      amount: expense.amount,
      category: expense.category,
      paymentMethod: expense.paymentMethod,
      date: expense.date ? expense.date.split('T')[0] : '',
      notes: expense.notes || '',
    });
    setFormError('');
    setIsModalOpen(true);
  };

  // Submit expense
  const handleSubmitExpense = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!formData.title.trim() || !formData.amount) {
      setFormError('Title and amount are required');
      return;
    }

    try {
      setFormSubmitting(true);
      if (editingExpense) {
        await api.put(`/expenses/${editingExpense._id}`, formData);
        showSuccess('Expense updated successfully');
      } else {
        await api.post('/expenses', formData);
        showSuccess('Expense recorded successfully');
      }
      setIsModalOpen(false);
      fetchData();
    } catch (err) {
      setFormError(err.message || 'Operation failed');
    } finally {
      setFormSubmitting(false);
    }
  };

  // Soft delete with Undo
  const handleDeleteExpense = async (id) => {
    try {
      setIsDeleting(id);
      const res = await api.delete(`/expenses/${id}`);
      fetchData();

      showUndo(
        'Expense moved to trash',
        async () => {
          try {
            await api.post(`/expenses/${id}/undo`);
            showSuccess('Expense restored!');
            fetchData();
          } catch (err) {
            showError('Could not restore expense');
          }
        },
        6000
      );
    } catch (err) {
      showError(err.message || 'Failed to delete');
    } finally {
      setIsDeleting(null);
    }
  };

  // Budget save
  const handleSaveBudget = async (e) => {
    e.preventDefault();
    try {
      await api.post('/budget', {
        amount: Number(budgetInput),
        month: selectedDate.month,
        year: selectedDate.year,
      });
      showSuccess('Monthly budget updated');
      setIsBudgetModalOpen(false);
      fetchData();
    } catch (err) {
      showError(err.message || 'Failed to update budget');
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            Expenses
          </h1>
          <p className="text-xs text-[#9ca3af] mt-0.5">
            Manage your daily outgoings, categories and monthly limits
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <MonthSelector
            month={selectedDate.month}
            year={selectedDate.year}
            onChange={setSelectedDate}
          />
          <button
            onClick={handleOpenAddModal}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#10b981] hover:bg-[#34d399] text-[#0b1f17] font-semibold text-xs tracking-wide transition-colors active:scale-95 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Add Expense</span>
          </button>
        </div>
      </div>

      {/* Budget Status & Alert */}
      {summary?.isOverBudget && (
        <AlertBanner
          type="danger"
          title="Monthly Expense Budget Exceeded"
          message={`You have exceeded your monthly budget limit of ${formatMoney(summary.budget, currency)}. Current spending: ${formatMoney(summary.totalSpent, currency)}`}
          action="Adjust Budget"
          onAction={() => setIsBudgetModalOpen(true)}
        />
      )}
      {summary?.isNearBudget && !summary?.isOverBudget && (
        <AlertBanner
          type="warning"
          title="Budget Limit Approaching"
          message={`You have utilized ${summary.budgetUsagePercent}% of your budget limit. Remaining: ${formatMoney(summary.remainingBudget, currency)}`}
          action="Adjust Budget"
          onAction={() => setIsBudgetModalOpen(true)}
        />
      )}

      {/* Budget Progress Card */}
      <div className="p-4 sm:p-5 rounded-xl bg-[#1a1a1a] border border-[#262626] shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
          <div>
            <span className="text-[11px] font-semibold text-[#808080] uppercase tracking-wider">
              Monthly Budget Progress
            </span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-xl sm:text-2xl font-bold text-white">
                {formatMoney(summary?.totalSpent || 0, currency)}
              </span>
              <span className="text-xs text-[#808080]">
                of {summary?.budget > 0 ? formatMoney(summary.budget, currency) : 'No limit set'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span
              className={`text-xs font-bold px-2 py-0.5 rounded ${
                summary?.isOverBudget
                  ? 'bg-[#291414] text-[#ef4444] border border-[#ef4444]/30'
                  : summary?.isNearBudget
                  ? 'bg-[#261f14] text-[#f59e0b] border border-[#f59e0b]/30'
                  : 'bg-[#142318] text-[#22c55e] border border-[#22c55e]/30'
              }`}
            >
              {summary?.budget > 0 ? `${summary.budgetUsagePercent}% Spent` : 'Unbudgeted'}
            </span>
            <button
              onClick={() => setIsBudgetModalOpen(true)}
              className="text-xs font-semibold text-[#9ca3af] hover:text-white px-2.5 py-1 rounded-lg bg-[#141414] hover:bg-[#222222] transition-colors border border-[#2e2e2e]"
            >
              {summary?.budget > 0 ? 'Edit Limit' : 'Set Limit'}
            </button>
          </div>
        </div>

        {summary?.budget > 0 && (
          <div className="w-full h-2 rounded-full bg-[#262626] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                summary.isOverBudget
                  ? 'bg-[#ef4444]'
                  : summary.isNearBudget
                  ? 'bg-[#f59e0b]'
                  : 'bg-[#22c55e]'
              }`}
              style={{ width: `${Math.min(100, summary.budgetUsagePercent)}%` }}
            />
          </div>
        )}
      </div>

      {/* Summary Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Spent"
          value={formatMoney(summary?.totalSpent || 0, currency)}
          subtitle="Selected month"
          icon={TrendingDown}
          variant="default"
        />
        <StatCard
          title="Transactions"
          value={summary?.count || 0}
          subtitle="Expense entries"
          icon={CreditCard}
        />
        <StatCard
          title="Average Expense"
          value={formatMoney(summary?.avgExpense || 0, currency)}
          subtitle="Per transaction"
        />
        <StatCard
          title="Largest Expense"
          value={formatMoney(summary?.maxExpense || 0, currency)}
          subtitle="Single purchase peak"
        />
      </div>

      {/* Filter and Search Bar */}
      <div className="p-3.5 sm:p-4 rounded-xl bg-[#1a1a1a] border border-[#262626] space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {/* Search */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#6b7280] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search expenses..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-[#141414] border border-[#7a7a7a] rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder-[#6b7280] focus:outline-none focus:border-[#10b981] transition-colors"
            />
          </div>

          {/* Category Filter */}
          <div>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full bg-[#141414] border border-[#7a7a7a] rounded-lg px-2.5 py-1.5 text-xs text-[#f5f5f5] focus:outline-none focus:border-[#10b981] cursor-pointer"
            >
              <option value="All" className="bg-[#1a1a1a]">All Categories</option>
              {expenseCategories.map((cat) => (
                <option key={cat} value={cat} className="bg-[#1a1a1a]">
                  {cat}
                </option>
              ))}
            </select>
          </div>

          {/* Payment Method Filter */}
          <div>
            <select
              value={selectedPaymentMethod}
              onChange={(e) => setSelectedPaymentMethod(e.target.value)}
              className="w-full bg-[#141414] border border-[#7a7a7a] rounded-lg px-2.5 py-1.5 text-xs text-[#f5f5f5] focus:outline-none focus:border-[#10b981] cursor-pointer"
            >
              <option value="All" className="bg-[#1a1a1a]">All Payment Methods</option>
              {PAYMENT_METHODS.map((pm) => (
                <option key={pm} value={pm} className="bg-[#1a1a1a]">
                  {pm}
                </option>
              ))}
            </select>
          </div>

          {/* Sort By */}
          <div className="flex gap-2">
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
              onClick={() => setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')}
              className="px-2.5 py-1.5 rounded-lg bg-[#141414] border border-[#2e2e2e] text-[#9ca3af] hover:text-white transition-colors"
              title="Toggle sort direction"
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Expenses Table (Desktop) / Cards (Mobile) */}
      <div className="rounded-xl bg-[#1a1a1a] border border-[#262626] shadow-sm overflow-hidden">
        {loading && expenses.length === 0 ? (
          <div className="p-10 flex justify-center text-[#808080]">
            <Loader2 className="w-6 h-6 text-[#10b981] animate-spin" />
          </div>
        ) : expenses.length === 0 ? (
          <EmptyState
            icon={CreditCard}
            title="No expenses found"
            description={
              search || selectedCategory !== 'All'
                ? 'Try adjusting your filters or search terms.'
                : 'No expenses have been recorded for this month yet.'
            }
            actionText="Record First Expense"
            onAction={handleOpenAddModal}
          />
        ) : (
          <>
            {/* Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#141414] text-[#808080] font-semibold border-b border-[#262626]">
                  <tr>
                    <th className="py-3 px-5">Title & Notes</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Payment Method</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-5 text-right">Amount</th>
                    <th className="py-3 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#262626]">
                  {expenses.map((exp) => (
                    <tr key={exp._id} className="hover:bg-[#141414] transition-colors">
                      <td className="py-3 px-5">
                        <div className="font-semibold text-white text-xs sm:text-sm">{exp.title}</div>
                        {exp.notes && (
                          <div className="text-[#808080] text-[11px] truncate max-w-xs mt-0.5">
                            {exp.notes}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-block px-2 py-0.5 rounded text-[10px] font-medium bg-[#141414] text-[#9ca3af] border border-[#2e2e2e]">
                          {exp.category}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-[#9ca3af]">{exp.paymentMethod}</td>
                      <td className="py-3 px-4 text-[#808080]">{formatDate(exp.date)}</td>
                      <td className="py-3 px-5 text-right font-bold text-[#ef4444] text-xs sm:text-sm">
                        -{formatMoney(exp.amount, currency)}
                      </td>
                      <td className="py-3 px-5 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => handleOpenEditModal(exp)}
                            className="p-1 rounded text-[#808080] hover:text-white hover:bg-[#222222] transition-colors"
                            title="Edit"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteExpense(exp._id)}
                            disabled={isDeleting === exp._id}
                            className="p-1 rounded text-[#808080] hover:text-[#ef4444] hover:bg-[#ef4444]/10 transition-colors"
                            title="Delete"
                          >
                            {isDeleting === exp._id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Card View */}
            <div className="md:hidden divide-y divide-[#262626] p-2">
              {expenses.map((exp) => (
                <div key={exp._id} className="p-3 space-y-1.5">
                  <div className="flex items-start justify-between">
                    <div>
                      <h4 className="text-xs sm:text-sm font-semibold text-white">{exp.title}</h4>
                      <p className="text-[11px] text-[#808080]">
                        {formatDate(exp.date)} • {exp.paymentMethod}
                      </p>
                    </div>
                    <span className="text-xs sm:text-sm font-bold text-[#ef4444]">
                      -{formatMoney(exp.amount, currency)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-medium bg-[#141414] text-[#9ca3af] border border-[#2e2e2e]">
                      {exp.category}
                    </span>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleOpenEditModal(exp)}
                        className="p-1 rounded text-[#808080] hover:text-white bg-[#141414]"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteExpense(exp._id)}
                        className="p-1 rounded text-[#808080] hover:text-[#ef4444] bg-[#141414]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Add / Edit Expense Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingExpense ? 'Edit Expense' : 'Add New Expense'}
        subtitle="Record your spending details"
      >
        {formError && (
          <div className="mb-4 p-2.5 rounded-lg bg-[#241414] border border-[#ef4444]/30 text-[#ef4444] text-xs">
            {formError}
          </div>
        )}

        <form onSubmit={handleSubmitExpense} className="space-y-3.5">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#9ca3af] mb-1">
              Title
            </label>
            <input
              type="text"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              placeholder="e.g. Dinner, Groceries, Electricity bill"
              required
              className="w-full bg-[#141414] border border-[#7a7a7a] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#10b981]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#9ca3af] mb-1">
                Amount ({currency})
              </label>
              <input
                type="number"
                step="any"
                min="0.01"
                value={formData.amount}
                onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                placeholder="0.00"
                required
                className="w-full bg-[#141414] border border-[#7a7a7a] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#10b981]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#9ca3af] mb-1">
                Date
              </label>
              <input
                type="date"
                value={formData.date}
                onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                required
                className="w-full bg-[#141414] border border-[#7a7a7a] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#10b981]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#9ca3af] mb-1">
                Category
              </label>
              <select
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                className="w-full bg-[#141414] border border-[#7a7a7a] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#10b981] cursor-pointer"
              >
                {expenseCategories.map((cat) => (
                  <option key={cat} value={cat} className="bg-[#1a1a1a]">
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#9ca3af] mb-1">
                Payment Method
              </label>
              <select
                value={formData.paymentMethod}
                onChange={(e) => setFormData({ ...formData, paymentMethod: e.target.value })}
                className="w-full bg-[#141414] border border-[#7a7a7a] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#10b981] cursor-pointer"
              >
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm} className="bg-[#1a1a1a]">
                    {pm}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#9ca3af] mb-1">
              Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              placeholder="Any additional context..."
              className="w-full bg-[#141414] border border-[#7a7a7a] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#10b981] resize-none"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-[#9ca3af] bg-[#222222]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={formSubmitting}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#10b981] hover:bg-[#34d399] text-[#0b1f17] transition-colors"
            >
              {formSubmitting ? 'Saving...' : editingExpense ? 'Update Expense' : 'Add Expense'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Monthly Budget Modal */}
      <Modal
        isOpen={isBudgetModalOpen}
        onClose={() => setIsBudgetModalOpen(false)}
        title="Set Monthly Expense Limit"
        subtitle={`Configure spending limit for ${new Date(selectedDate.year, selectedDate.month - 1).toLocaleString('default', { month: 'long', year: 'numeric' })}`}
      >
        <form onSubmit={handleSaveBudget} className="space-y-3.5">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#9ca3af] mb-1">
              Monthly Limit Amount ({currency})
            </label>
            <input
              type="number"
              step="any"
              min="0"
              value={budgetInput}
              onChange={(e) => setBudgetInput(e.target.value)}
              placeholder="e.g. 50000"
              required
              className="w-full bg-[#141414] border border-[#7a7a7a] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#10b981]"
            />
            <p className="text-[11px] text-[#808080] mt-1.5">
              Automated notifications alert you when spending approaches or exceeds this amount.
            </p>
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsBudgetModalOpen(false)}
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-[#9ca3af] bg-[#222222]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#10b981] hover:bg-[#34d399] text-[#0b1f17] transition-colors"
            >
              Save Limit
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default ExpensesPage;
