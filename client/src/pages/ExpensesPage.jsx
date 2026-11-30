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
import ExpenseFilterBar from '../components/expenses/ExpenseFilterBar';
import ExpenseTable from '../components/expenses/ExpenseTable';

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
          <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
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
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--color-primary-text)] font-semibold text-xs tracking-wide transition-colors active:scale-95 shadow-sm"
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
      <div className="p-4 sm:p-5 rounded-xl bg-[var(--color-surface)] border border-[#262626] shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
          <div>
            <span className="text-[11px] font-semibold text-[var(--color-text-muted)] uppercase tracking-wider">
              Monthly Budget Progress
            </span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-xl sm:text-2xl font-bold text-white">
                {formatMoney(summary?.totalSpent || 0, currency)}
              </span>
              <span className="text-xs text-[var(--color-text-muted)]">
                of {summary?.budget > 0 ? formatMoney(summary.budget, currency) : 'No limit set'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span
              className={`text-xs font-bold px-2 py-0.5 rounded ${
                summary?.isOverBudget
                  ? 'bg-[#291414] text-[var(--color-expense)] border border-[var(--color-expense)]/30'
                  : summary?.isNearBudget
                  ? 'bg-[#261f14] text-[var(--color-warning)] border border-[var(--color-warning)]/30'
                  : 'bg-[#142318] text-[#22c55e] border border-[#22c55e]/30'
              }`}
            >
              {summary?.budget > 0 ? `${summary.budgetUsagePercent}% Spent` : 'Unbudgeted'}
            </span>
            <button
              onClick={() => setIsBudgetModalOpen(true)}
              className="text-xs font-semibold text-[var(--color-text-muted)] hover:text-white px-2.5 py-1 rounded-lg bg-[var(--color-bg)] hover:bg-[var(--color-surface-2)] transition-colors border border-[#2e2e2e]"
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
                  ? 'bg-[var(--color-expense)]'
                  : summary.isNearBudget
                  ? 'bg-[var(--color-warning)]'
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
      <ExpenseFilterBar
        search={search}
        setSearch={setSearch}
        selectedCategory={selectedCategory}
        setSelectedCategory={setSelectedCategory}
        expenseCategories={expenseCategories}
        selectedPaymentMethod={selectedPaymentMethod}
        setSelectedPaymentMethod={setSelectedPaymentMethod}
        paymentMethods={PAYMENT_METHODS}
        sortBy={sortBy}
        setSortBy={setSortBy}
        sortOrder={sortOrder}
        setSortOrder={setSortOrder}
      />

      {/* Expenses Table (Desktop) / Cards (Mobile) */}
      <div className="rounded-xl bg-[var(--color-surface)] border border-[#262626] shadow-sm overflow-hidden">
        {loading && expenses.length === 0 ? (
          <div className="p-10 flex justify-center text-[var(--color-text-muted)]">
            <Loader2 className="w-6 h-6 text-[var(--color-primary)] animate-spin" />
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
          <ExpenseTable
            expenses={expenses}
            currency={currency}
            formatMoney={formatMoney}
            onEdit={handleOpenEditModal}
            onDelete={handleDeleteExpense}
            isDeleting={isDeleting}
          />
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
          <div className="mb-4 p-2.5 rounded-lg bg-[#241414] border border-[var(--color-expense)]/30 text-[var(--color-expense)] text-xs">
            {formError}
          </div>
        )}

        <form onSubmit={handleSubmitExpense} className="space-y-3.5">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
              Title
            </label>
            <input
              type="text"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              placeholder="e.g. Dinner, Groceries, Electricity bill"
              required
              className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--color-primary)]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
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
                className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--color-primary)]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                Date
              </label>
              <input
                type="date"
                value={formData.date}
                onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                required
                className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--color-primary)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                Category
              </label>
              <select
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--color-primary)] cursor-pointer"
              >
                {expenseCategories.map((cat) => (
                  <option key={cat} value={cat} className="bg-[var(--color-surface)]">
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                Payment Method
              </label>
              <select
                value={formData.paymentMethod}
                onChange={(e) => setFormData({ ...formData, paymentMethod: e.target.value })}
                className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--color-primary)] cursor-pointer"
              >
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm} className="bg-[var(--color-surface)]">
                    {pm}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
              Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              placeholder="Any additional context..."
              className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--color-primary)] resize-none"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-[var(--color-text-muted)] bg-[var(--color-surface-2)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={formSubmitting}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--color-primary-text)] transition-colors"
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
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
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
              className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--color-primary)]"
            />
            <p className="text-[11px] text-[var(--color-text-muted)] mt-1.5">
              Automated notifications alert you when spending approaches or exceeds this amount.
            </p>
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsBudgetModalOpen(false)}
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-[var(--color-text-muted)] bg-[var(--color-surface-2)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--color-primary-text)] transition-colors"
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
