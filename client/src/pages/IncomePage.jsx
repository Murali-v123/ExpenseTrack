import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  Plus,
  Search,
  Trash2,
  Edit2,
  Calendar,
  Loader2,
  ArrowUpDown,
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
import ConfirmModal from '../components/common/ConfirmModal';

const INCOME_CATEGORIES = [
  'Salary',
  'Freelance',
  'Business',
  'Gift',
  'Refund',
  'Other',
];

const IncomePage = () => {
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
  const [incomes, setIncomes] = useState([]);
  const [summary, setSummary] = useState(null);

  // Filters
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [sortBy, setSortBy] = useState('date');
  const [sortOrder, setSortOrder] = useState('desc');

  // Modals
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingIncome, setEditingIncome] = useState(null);
  const [isDeleting, setIsDeleting] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState({ isOpen: false, id: null, title: '' });

  // Form
  const [formData, setFormData] = useState({
    title: '',
    amount: '',
    category: 'Salary',
    date: new Date().toISOString().split('T')[0],
    notes: '',
  });
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const fetchData = async () => {
    try {
      setLoading(true);
      const [incRes, sumRes] = await Promise.all([
        api.get('/income', {
          params: {
            month: selectedDate.month,
            year: selectedDate.year,
            search: search.trim() || undefined,
            category: selectedCategory !== 'All' ? selectedCategory : undefined,
            sortBy,
            order: sortOrder,
          },
        }),
        api.get('/income/summary', {
          params: {
            month: selectedDate.month,
            year: selectedDate.year,
          },
        }),
      ]);

      setIncomes(incRes.data.incomes || []);
      setSummary(sumRes.data.summary || null);
    } catch (err) {
      console.error('Failed to fetch income data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedDate, selectedCategory, sortBy, sortOrder]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchData();
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const handleOpenAddModal = () => {
    setEditingIncome(null);
    setFormData({
      title: '',
      amount: '',
      category: 'Salary',
      date: new Date().toISOString().split('T')[0],
      notes: '',
    });
    setFormError('');
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (inc) => {
    setEditingIncome(inc);
    setFormData({
      title: inc.title,
      amount: inc.amount,
      category: inc.category,
      date: inc.date ? inc.date.split('T')[0] : '',
      notes: inc.notes || '',
    });
    setFormError('');
    setIsModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!formData.title.trim() || !formData.amount) {
      setFormError('Title and amount are required');
      return;
    }

    try {
      setFormSubmitting(true);
      if (editingIncome) {
        await api.put(`/income/${editingIncome._id}`, formData);
        showSuccess('Income updated successfully');
      } else {
        await api.post('/income', formData);
        showSuccess('Income recorded successfully');
      }
      setIsModalOpen(false);
      fetchData();
    } catch (err) {
      setFormError(err.message || 'Failed to save income record');
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleDeleteRequest = (inc) => {
    setDeleteConfirm({ isOpen: true, id: inc._id, title: inc.title });
  };

  const handleDelete = async (id) => {
    try {
      setIsDeleting(id);
      setDeleteConfirm({ isOpen: false, id: null, title: '' });
      await api.delete(`/income/${id}`);
      fetchData();
      showUndo('Income moved to trash', async () => {
        try {
          await api.post(`/income/${id}/restore`);
          fetchData();
          showSuccess('Income restored');
        } catch {
          showError('Could not restore income');
        }
      });
    } catch (err) {
      showError(err.response?.data?.message || 'Failed to delete income');
    } finally {
      setIsDeleting(null);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            Income
          </h1>
          <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
            Track salaries, freelance earnings, client payments and refunds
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
            <span>Add Income</span>
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          title="Total Monthly Income"
          value={formatMoney(summary?.totalIncome || 0, currency)}
          subtitle="Earned this month"
          icon={TrendingUp}
          variant="emerald"
        />

        <StatCard
          title="Income Streams"
          value={summary?.count || 0}
          subtitle="Recorded inflow items"
        />

        <StatCard
          title="Average Inflow"
          value={formatMoney(summary?.avgIncome || 0, currency)}
          subtitle="Per payment receipt"
        />
      </div>

      {/* Filters */}
      <div className="p-3.5 sm:p-4 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border-subtle)] space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--color-text-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search income receipts..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder-[var(--color-text-subtle)] focus:outline-none focus:border-[var(--color-primary)] transition-colors"
            />
          </div>

          <div>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-2.5 py-1.5 text-xs text-[var(--color-text)] focus:outline-none focus:border-[var(--color-primary)] cursor-pointer"
            >
              <option value="All" className="bg-[var(--color-surface)]">All Categories</option>
              {INCOME_CATEGORIES.map((cat) => (
                <option key={cat} value={cat} className="bg-[var(--color-surface)]">
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="flex gap-2">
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
              onClick={() => setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')}
              className="px-2.5 py-1.5 rounded-lg bg-[var(--color-bg)] border border-[var(--color-border-muted)] text-[var(--color-text-muted)] hover:text-white transition-colors"
              title="Toggle sort direction"
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Income Records List */}
      <div className="rounded-xl bg-[var(--color-surface)] border border-[var(--color-border-subtle)] shadow-sm overflow-hidden">
        {loading && incomes.length === 0 ? (
          <div className="p-10 flex justify-center text-[var(--color-text-muted)]">
            <Loader2 className="w-6 h-6 text-[var(--color-primary)] animate-spin" />
          </div>
        ) : incomes.length === 0 ? (
          <EmptyState
            icon={TrendingUp}
            title="No income records found"
            description={
              search || selectedCategory !== 'All'
                ? 'Try adjusting your search criteria or category filter.'
                : 'No income items recorded for this month yet.'
            }
            actionText="Add Income Entry"
            onAction={handleOpenAddModal}
          />
        ) : (
          <>
            {/* Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--color-bg)] text-[var(--color-text-muted)] font-semibold border-b border-[var(--color-border-subtle)]">
                  <tr>
                    <th className="py-3 px-5">Source / Title</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-5 text-right">Amount</th>
                    <th className="py-3 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border-subtle)]">
                  {incomes.map((inc) => (
                    <tr key={inc._id} className="hover:bg-[var(--color-bg)] transition-colors">
                      <td className="py-3 px-5">
                        <div className="font-semibold text-white text-xs sm:text-sm">{inc.title}</div>
                        {inc.notes && (
                          <div className="text-[var(--color-text-muted)] text-[11px] truncate max-w-xs mt-0.5">
                            {inc.notes}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-block px-2 py-0.5 rounded text-[10px] font-medium bg-[var(--color-bg)] text-[var(--color-text-muted)] border border-[var(--color-border-muted)]">
                          {inc.category}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-[var(--color-text-muted)]">{formatDate(inc.date)}</td>
                      <td className="py-3 px-5 text-right font-bold text-[var(--color-success)] text-xs sm:text-sm">
                        +{formatMoney(inc.amount, currency)}
                      </td>
                      <td className="py-3 px-5 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => handleOpenEditModal(inc)}
                            className="p-1 rounded text-[var(--color-text-muted)] hover:text-white hover:bg-[var(--color-surface-2)] transition-colors"
                            title="Edit"
                            aria-label={`Edit income: ${inc.title}`}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteRequest(inc)}
                            disabled={isDeleting === inc._id}
                            className="p-1 rounded text-[var(--color-text-muted)] hover:text-[var(--color-expense)] hover:bg-[var(--color-expense)]/10 transition-colors"
                            title="Delete"
                            aria-label={`Delete income: ${inc.title}`}
                          >
                            {isDeleting === inc._id ? (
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
            <div className="md:hidden divide-y divide-[var(--color-border-subtle)] p-2">
              {incomes.map((inc) => (
                <div key={inc._id} className="p-3 space-y-1.5">
                  <div className="flex items-start justify-between">
                    <div>
                      <h4 className="text-xs sm:text-sm font-semibold text-white">{inc.title}</h4>
                      <p className="text-[11px] text-[var(--color-text-muted)]">{formatDate(inc.date)}</p>
                    </div>
                    <span className="text-xs sm:text-sm font-bold text-[var(--color-success)]">
                      +{formatMoney(inc.amount, currency)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-medium bg-[var(--color-bg)] text-[var(--color-text-muted)] border border-[var(--color-border-muted)]">
                      {inc.category}
                    </span>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleOpenEditModal(inc)}
                        className="p-1 rounded text-[var(--color-text-muted)] hover:text-white bg-[var(--color-bg)]"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDelete(inc._id)}
                        className="p-1 rounded text-[var(--color-text-muted)] hover:text-[var(--color-expense)] bg-[var(--color-bg)]"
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

      {/* Add / Edit Income Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingIncome ? 'Edit Income' : 'Add Income Entry'}
        subtitle="Log income into your account"
      >
        {formError && (
          <div className="mb-4 p-2.5 rounded-lg bg-[var(--color-danger-surface)] border border-[var(--color-expense)]/30 text-[var(--color-expense)] text-xs">
            {formError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
              Title / Source
            </label>
            <input
              type="text"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              placeholder="e.g. Salary, Client Milestone, Refund"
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

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
              Category
            </label>
            <select
              value={formData.category}
              onChange={(e) => setFormData({ ...formData, category: e.target.value })}
              className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--color-primary)] cursor-pointer"
            >
              {INCOME_CATEGORIES.map((cat) => (
                <option key={cat} value={cat} className="bg-[var(--color-surface)]">
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
              Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              placeholder="Any details or transfer notes..."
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
              {formSubmitting ? 'Saving...' : editingIncome ? 'Update Income' : 'Add Income'}
            </button>
          </div>
        </form>
      </Modal>

      {/* P14 — WCAG: Confirm before deleting income */}
      <ConfirmModal
        isOpen={deleteConfirm.isOpen}
        onClose={() => setDeleteConfirm({ isOpen: false, id: null, title: '' })}
        onConfirm={() => handleDelete(deleteConfirm.id)}
        title="Delete Income?"
        message={`Are you sure you want to delete "${deleteConfirm.title}"? This will be moved to trash and can be restored.`}
        confirmText="Delete"
        isDanger
      />
    </div>
  );
};

export default IncomePage;
