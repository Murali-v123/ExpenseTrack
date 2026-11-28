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
            <Repeat className="w-6 h-6 text-[#10b981]" />
            <span>Recurring Payments</span>
          </h1>
          <p className="text-xs text-[#9ca3af] mt-0.5">
            Automate and track fixed subscriptions, rent, utility bills and recharges
          </p>
        </div>

        <button
          onClick={handleOpenAdd}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#10b981] hover:bg-[#34d399] text-[#0b1f17] font-semibold text-xs tracking-wide transition-colors active:scale-95 shadow-sm self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>New Schedule</span>
        </button>
      </div>

      {/* Explanatory Banner */}
      <div className="p-3.5 sm:p-4 rounded-xl bg-[#1a1a1a] border border-[#262626] text-xs text-[#9ca3af] flex items-start gap-3">
        <Clock className="w-4 h-4 text-[#10b981] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          Recurring schedules track your expected upcoming dues without generating unexpected duplicate entries. You can record a due payment directly with one click to log it as an active expense and advance the schedule.
        </p>
      </div>

      {/* List of Recurring Schedules */}
      {loading ? (
        <div className="p-12 flex justify-center text-[#808080]">
          <Loader2 className="w-6 h-6 text-[#10b981] animate-spin" />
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
                    ? 'bg-[#141414] border-[#262626] opacity-75'
                    : isDue
                    ? 'bg-[#1a1515] border-[#ef4444]/30'
                    : 'bg-[#1a1a1a] border-[#262626] hover:border-[#383838]'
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
                              ? 'bg-[#222222] text-[#808080]'
                              : isDue
                              ? 'bg-[#291414] text-[#ef4444] border border-[#ef4444]/30'
                              : 'bg-[#142318] text-[#22c55e] border border-[#22c55e]/30'
                          }`}
                        >
                          {isPaused ? 'Paused' : isDue ? 'Due Now' : item.frequency}
                        </span>
                      </div>
                      <p className="text-xs text-[#808080] mt-0.5">{item.category} • {item.paymentMethod}</p>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleToggleStatus(item._id)}
                        className="p-1 rounded text-[#808080] hover:text-white hover:bg-[#222222] transition-colors"
                        title={isPaused ? 'Resume schedule' : 'Pause schedule'}
                      >
                        {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        onClick={() => handleOpenEdit(item)}
                        className="p-1 rounded text-[#808080] hover:text-white hover:bg-[#222222] transition-colors"
                        title="Edit schedule"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDelete(item._id)}
                        className="p-1 rounded text-[#808080] hover:text-[#ef4444] hover:bg-[#ef4444]/10 transition-colors"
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
                    <div className="flex items-center gap-1.5 text-xs text-[#808080] mt-1">
                      <Calendar className="w-3.5 h-3.5 text-[#10b981]" />
                      <span>Next Due: {formatDate(item.nextDueDate)}</span>
                      {item.daysUntilDue > 0 && (
                        <span className="text-[#6b7280]">({item.daysUntilDue} days away)</span>
                      )}
                    </div>
                  </div>

                  {item.notes && (
                    <p className="text-xs text-[#808080] mb-3 line-clamp-1 italic">{item.notes}</p>
                  )}
                </div>

                <div className="pt-2.5 border-t border-[#262626] flex items-center justify-between">
                  <span className="text-[11px] text-[#808080] capitalize">Repeats {item.frequency}</span>
                  <button
                    onClick={() => handleRecordNow(item)}
                    disabled={isPaused || processingId === item._id}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#141414] hover:bg-[#222222] text-[#f5f5f5] border border-[#2e2e2e] text-xs font-semibold transition-colors disabled:opacity-40"
                  >
                    {processingId === item._id ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <CheckCircle className="w-3 h-3 text-[#22c55e]" />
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
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#9ca3af] mb-1">
              Title
            </label>
            <input
              type="text"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              placeholder="e.g. Rent, Netflix, Internet Bill"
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
                Frequency
              </label>
              <select
                value={formData.frequency}
                onChange={(e) => setFormData({ ...formData, frequency: e.target.value })}
                className="w-full bg-[#141414] border border-[#7a7a7a] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#10b981] cursor-pointer"
              >
                {FREQUENCIES.map((f) => (
                  <option key={f.id} value={f.id} className="bg-[#1a1a1a]">
                    {f.label}
                  </option>
                ))}
              </select>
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
                {PREDEFINED_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat} className="bg-[#1a1a1a]">
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#9ca3af] mb-1">
                Next Due Date
              </label>
              <input
                type="date"
                value={formData.startDate}
                onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                required
                className="w-full bg-[#141414] border border-[#7a7a7a] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#10b981]"
              />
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
              placeholder="e.g. Account number, contract renewal..."
              className="w-full bg-[#141414] border border-[#7a7a7a] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#10b981] resize-none"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-[#9ca3af] bg-[#222222] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#10b981] hover:bg-[#34d399] text-[#0b1f17] transition-colors cursor-pointer"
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
