import React, { useState } from 'react';
import { Plus, Loader2, ArrowUpRight, ArrowDownLeft } from 'lucide-react';
import Modal from './common/Modal';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const DEFAULT_EXPENSE_CATS = ['Food', 'Groceries', 'Transport', 'Shopping', 'Bills', 'Other'];
const DEFAULT_INCOME_CATS = ['Salary', 'Freelance', 'Business', 'Gift', 'Other'];

const QuickAddModal = ({ isOpen, onClose, onSuccess }) => {
  const { user } = useAuth();
  const currency = user?.currency || 'INR';
  const { showSuccess, showError } = useToast();

  const [type, setType] = useState('expense'); // 'expense' | 'income'
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Food');
  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleTypeChange = (newType) => {
    setType(newType);
    setCategory(newType === 'expense' ? 'Food' : 'Salary');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!title.trim() || !amount) {
      showError('Please fill in title and amount');
      return;
    }

    try {
      setIsSubmitting(true);
      if (type === 'expense') {
        await api.post('/expenses', {
          title: title.trim(),
          amount: Number(amount),
          category,
          date,
          paymentMethod: 'UPI',
        });
        showSuccess(`Expense of ₹${amount} recorded!`);
      } else {
        await api.post('/income', {
          title: title.trim(),
          amount: Number(amount),
          category,
          date,
        });
        showSuccess(`Income of ₹${amount} recorded!`);
      }

      setTitle('');
      setAmount('');
      setDate(new Date().toISOString().split('T')[0]);
      onClose();
      if (onSuccess) onSuccess();
    } catch (err) {
      showError(err.message || 'Failed to record transaction');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Quick Add Transaction"
      subtitle="Rapidly record your financial activity in seconds"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Toggle Type: Expense or Income */}
        <div className="grid grid-cols-2 p-1 rounded-lg bg-[var(--color-bg)] border border-[var(--color-surface-hover)]">
          <button
            type="button"
            onClick={() => handleTypeChange('expense')}
            className={`py-2 rounded-md font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors ${
              type === 'expense'
                ? 'bg-[var(--color-danger-bg)] text-[var(--color-expense)] border border-[var(--color-expense)]/30 shadow-sm'
                : 'text-[var(--color-text-muted)] hover:text-white'
            }`}
          >
            <ArrowUpRight className="w-3.5 h-3.5" />
            <span>Expense</span>
          </button>
          <button
            type="button"
            onClick={() => handleTypeChange('income')}
            className={`py-2 rounded-md font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors ${
              type === 'income'
                ? 'bg-[var(--color-success-bg)] text-[var(--color-success)] border border-[var(--color-success)]/30 shadow-sm'
                : 'text-[var(--color-text-muted)] hover:text-white'
            }`}
          >
            <ArrowDownLeft className="w-3.5 h-3.5" />
            <span>Income</span>
          </button>
        </div>

        {/* Title */}
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
            Title / Note
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={type === 'expense' ? 'e.g. Coffee, Taxi, Grocery' : 'e.g. Freelance invoice, Salary'}
            required
            autoFocus
            className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--color-primary)]"
          />
        </div>

        {/* Amount & Date */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
              Amount ({currency})
            </label>
            <input
              type="number"
              step="any"
              min="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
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
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
              className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--color-primary)]"
            />
          </div>
        </div>

        {/* Category */}
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
            Category
          </label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--color-primary)] cursor-pointer"
          >
            {(type === 'expense' ? DEFAULT_EXPENSE_CATS : DEFAULT_INCOME_CATS).map((cat) => (
              <option key={cat} value={cat} className="bg-[var(--color-surface)]">
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="pt-2 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-semibold text-[var(--color-text-muted)] hover:text-white bg-[var(--color-surface-2)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="px-5 py-2 rounded-lg text-xs font-semibold bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--color-primary-text)] transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5" />
                <span>Save {type === 'expense' ? 'Expense' : 'Income'}</span>
              </>
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
};

export default QuickAddModal;
