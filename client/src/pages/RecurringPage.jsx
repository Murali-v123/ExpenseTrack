import React, { useState, useEffect } from 'react';
import {
  Repeat,
  Plus,
  Play,
  Pause,
  Trash2,
  Edit2,
  CheckCircle,
  Calendar,
  Clock,
  Loader2,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { usePrivacy } from '../context/PrivacyContext';
import { useToast } from '../context/ToastContext';
import { formatDate } from '../utils/currency';
import Modal from '../components/common/Modal';
import EmptyState from '../components/common/EmptyState';
import ConfirmModal from '../components/common/ConfirmModal';

const FREQUENCIES = [
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'yearly', label: 'Yearly' },
];

const PREDEFINED_CATEGORIES = [
  'Bills',
  'Subscriptions',
  'Groceries',
  'Food',
  'Transport',
  'Education',
  'Entertainment',
  'Healthcare',
  'Other',
];

const RecurringPage = () => {
  const { user } = useAuth();
  const currency = user?.currency || 'INR';
  const { formatMoney } = usePrivacy();
  const { showSuccess, showError } = useToast();

  const [loading, setLoading] = useState(true);
  const [schedules, setSchedules] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState(null);
  const [processingId, setProcessingId] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState({ isOpen: false, id: null });

  const [formData, setFormData] = useState({
    title: '',
    amount: '',
    category: 'Subscriptions',
    paymentMethod: 'UPI',
    frequency: 'monthly',
    startDate: new Date().toISOString().split('T')[0],
    notes: '',
  });

  const fetchSchedules = async () => {
    try {
      setLoading(true);
      const { data } = await api.get('/recurring');
      setSchedules(data.recurring || []);
    } catch (err) {
      console.error('Failed to load recurring schedules:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSchedules();
  }, []);

  const handleOpenAdd = () => {
    setEditingSchedule(null);
    setFormData({
      title: '',
      amount: '',
      category: 'Subscriptions',
      paymentMethod: 'UPI',
      frequency: 'monthly',
      startDate: new Date().toISOString().split('T')[0],
      notes: '',
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (schedule) => {
    setEditingSchedule(schedule);
    setFormData({
      title: schedule.title,
      amount: schedule.amount.toString(),
      category: schedule.category,
      paymentMethod: schedule.paymentMethod,
      frequency: schedule.frequency,
      startDate: new Date(schedule.nextDueDate).toISOString().split('T')[0],
      notes: schedule.notes || '',
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.title.trim() || !formData.amount) {
      showError('Please enter title and amount');
      return;
    }

    try {
      if (editingSchedule) {
        await api.put(`/recurring/${editingSchedule._id}`, {
          ...formData,
          amount: Number(formData.amount),
        });
        showSuccess('Recurring schedule updated');
      } else {
        await api.post('/recurring', {
          ...formData,
          amount: Number(formData.amount),
        });
        showSuccess('Recurring schedule created');
      }
      setIsModalOpen(false);
      fetchSchedules();
    } catch (err) {
      showError(err.message || 'Failed to save recurring schedule');
    }
  };

  const handleToggleStatus = async (id) => {
    try {
      const { data } = await api.patch(`/recurring/${id}/toggle`);
      showSuccess(data.message);
      fetchSchedules();
    } catch (err) {
      showError(err.message || 'Failed to update schedule status');
    }
  };

  const handleDelete = (id) => {
    setDeleteConfirm({ isOpen: true, id });
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirm.id) return;
    try {
      await api.delete(`/recurring/${deleteConfirm.id}`);
      showSuccess('Recurring schedule deleted');
      fetchSchedules();
    } catch (err) {
      showError(err.message || 'Failed to delete schedule');
    } finally {
      setDeleteConfirm({ isOpen: false, id: null });
    }
  };

  const handleRecordNow = async (schedule) => {
    try {
      setProcessingId(schedule._id);
      const { data } = await api.post(`/recurring/${schedule._id}/record`, {
        date: new Date(),
      });
      showSuccess(data.message);
      fetchSchedules();
    } catch (err) {
      showError(err.message || 'Failed to record recurring transaction');
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <Repeat className="w-6 h-6 text-[var(--color-primary)]" />
            <span>Recurring Payments</span>
          </h1>
          <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
            Automate and track fixed subscriptions, rent, utility bills and recharges
          </p>
        </div>

        <button
          onClick={handleOpenAdd}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--color-primary-text)] font-semibold text-xs tracking-wide transition-colors active:scale-95 shadow-sm self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>New Schedule</span>
        </button>
      </div>

      {/* Explanatory Banner */}
      <div className="p-3.5 sm:p-4 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border-subtle)] text-xs text-[var(--color-text-muted)] flex items-start gap-3">
        <Clock className="w-4 h-4 text-[var(--color-primary)] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          Recurring schedules track your expected upcoming dues without generating unexpected duplicate entries. You can record a due payment directly with one click to log it as an active expense and advance the schedule.
        </p>
      </div>

      {/* List of Recurring Schedules */}
      {loading ? (
        <div className="p-12 flex justify-center text-[var(--color-text-muted)]">
          <Loader2 className="w-6 h-6 text-[var(--color-primary)] animate-spin" />
        </div>
      ) : schedules.length === 0 ? (
        <EmptyState
          icon={Repeat}
          title="No recurring schedules"
          description="Create recurring rules for rent, broadband, gym, streaming, or bills to stay ahead of upcoming dues."
          actionText="Create Recurring Schedule"
          onAction={handleOpenAdd}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {schedules.map((item) => {
            const isPaused = item.status === 'paused';
            const isDue = item.isDue;

            return (
              <div
                key={item._id}
                className={`p-4 rounded-xl border transition-colors flex flex-col justify-between ${
                  isPaused
                    ? 'bg-[var(--color-bg)] border-[var(--color-border-subtle)] opacity-75'
                    : isDue
                    ? 'bg-[var(--color-danger-surface)] border-[var(--color-expense)]/30'
                    : 'bg-[var(--color-surface)] border-[var(--color-border-subtle)] hover:border-[var(--color-border)]'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-white truncate">{item.title}</h3>
                        <span
                          className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                            isPaused
                              ? 'bg-[var(--color-surface-2)] text-[var(--color-text-muted)]'
                              : isDue
                              ? 'bg-[var(--color-danger-bg)] text-[var(--color-expense)] border border-[var(--color-expense)]/30'
                              : 'bg-[var(--color-success-bg)] text-[var(--color-success)] border border-[var(--color-success)]/30'
                          }`}
                        >
                          {isPaused ? 'Paused' : isDue ? 'Due Now' : item.frequency}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--color-text-muted)] mt-0.5">{item.category} • {item.paymentMethod}</p>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleToggleStatus(item._id)}
                        className="p-1 rounded text-[var(--color-text-muted)] hover:text-white hover:bg-[var(--color-surface-2)] transition-colors"
                        title={isPaused ? 'Resume schedule' : 'Pause schedule'}
                      >
                        {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        onClick={() => handleOpenEdit(item)}
                        className="p-1 rounded text-[var(--color-text-muted)] hover:text-white hover:bg-[var(--color-surface-2)] transition-colors"
                        title="Edit schedule"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDelete(item._id)}
                        className="p-1 rounded text-[var(--color-text-muted)] hover:text-[var(--color-expense)] hover:bg-[var(--color-expense)]/10 transition-colors"
                        title="Delete schedule"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mb-3">
                    <p className="text-xl font-bold text-white">
                      {formatMoney(item.amount, currency)}
                    </p>
                    <div className="flex items-center gap-1.5 text-xs text-[var(--color-text-muted)] mt-1">
                      <Calendar className="w-3.5 h-3.5 text-[var(--color-primary)]" />
                      <span>Next Due: {formatDate(item.nextDueDate)}</span>
                      {item.daysUntilDue > 0 && (
                        <span className="text-[var(--color-text-subtle)]">({item.daysUntilDue} days away)</span>
                      )}
                    </div>
                  </div>

                  {item.notes && (
                    <p className="text-xs text-[var(--color-text-muted)] mb-3 line-clamp-1 italic">{item.notes}</p>
                  )}
                </div>

                <div className="pt-2.5 border-t border-[var(--color-border-subtle)] flex items-center justify-between">
                  <span className="text-[11px] text-[var(--color-text-muted)] capitalize">Repeats {item.frequency}</span>
                  <button
                    onClick={() => handleRecordNow(item)}
                    disabled={isPaused || processingId === item._id}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--color-bg)] hover:bg-[var(--color-surface-2)] text-[var(--color-text)] border border-[var(--color-border-muted)] text-xs font-semibold transition-colors disabled:opacity-40"
                  >
                    {processingId === item._id ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <CheckCircle className="w-3 h-3 text-[var(--color-success)]" />
                    )}
                    <span>Record Payment</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal: Create / Edit Recurring Schedule */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingSchedule ? 'Edit Recurring Schedule' : 'Create Recurring Schedule'}
        subtitle="Configure reminders for subscriptions and fixed bills"
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
              Title
            </label>
            <input
              type="text"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              placeholder="e.g. Rent, Netflix, Internet Bill"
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
                Frequency
              </label>
              <select
                value={formData.frequency}
                onChange={(e) => setFormData({ ...formData, frequency: e.target.value })}
                className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--color-primary)] cursor-pointer"
              >
                {FREQUENCIES.map((f) => (
                  <option key={f.id} value={f.id} className="bg-[var(--color-surface)]">
                    {f.label}
                  </option>
                ))}
              </select>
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
                {PREDEFINED_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat} className="bg-[var(--color-surface)]">
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                Next Due Date
              </label>
              <input
                type="date"
                value={formData.startDate}
                onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                required
                className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--color-primary)]"
              />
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
              placeholder="e.g. Account number, contract renewal..."
              className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--color-primary)] resize-none"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-[var(--color-text-muted)] bg-[var(--color-surface-2)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--color-primary-text)] transition-colors cursor-pointer"
            >
              {editingSchedule ? 'Update Schedule' : 'Create Schedule'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        isOpen={deleteConfirm.isOpen}
        onClose={() => setDeleteConfirm({ isOpen: false, id: null })}
        onConfirm={handleConfirmDelete}
        title="Delete Recurring Schedule"
        message="Delete this recurring schedule? This will not delete previously recorded expenses."
        confirmText="Delete Schedule"
        isDanger={true}
      />
    </div>
  );
};

export default RecurringPage;
