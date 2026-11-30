import React, { useState, useEffect } from 'react';
import {
  PiggyBank,
  Plus,
  ArrowDownLeft,
  ArrowUpRight,
  Edit2,
  Trash2,
  CheckCircle2,
  Target,
  Laptop,
  Smartphone,
  Plane,
  Car,
  Home,
  Shield,
  GraduationCap,
  Layers,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { formatCurrency, formatDate } from '../utils/currency';
import { usePrivacy } from '../context/PrivacyContext';
import { useToast } from '../context/ToastContext';
import StatCard from '../components/common/StatCard';
import Modal from '../components/common/Modal';
import EmptyState from '../components/common/EmptyState';
import ConfirmModal from '../components/common/ConfirmModal';
import SavingsGoalCard from '../components/savings/SavingsGoalCard';

const GOAL_ICONS = [
  { id: 'piggy-bank', label: 'Piggy Bank', icon: PiggyBank },
  { id: 'laptop', label: 'Tech & Laptop', icon: Laptop },
  { id: 'phone', label: 'Phone', icon: Smartphone },
  { id: 'plane', label: 'Travel', icon: Plane },
  { id: 'car', label: 'Vehicle', icon: Car },
  { id: 'home', label: 'Home', icon: Home },
  { id: 'shield', label: 'Emergency', icon: Shield },
  { id: 'education', label: 'Education', icon: GraduationCap },
];

const GOAL_CATEGORIES = [
  'Emergency Fund',
  'Gadgets & Tech',
  'Travel & Vacation',
  'Vehicle',
  'Home & Living',
  'Education',
  'Investment',
  'Other',
];

const getGoalIconComponent = (iconId) => {
  const match = GOAL_ICONS.find((i) => i.id === iconId);
  return match ? match.icon : PiggyBank;
};

const SavingsPage = () => {
  const { user } = useAuth();
  const currency = user?.currency || 'INR';
  const { formatMoney } = usePrivacy();
  const { showSuccess, showError } = useToast();

  const [loading, setLoading] = useState(true);
  const [balanceData, setBalanceData] = useState({
    balance: 0,
    totalDeposits: 0,
    totalWithdrawals: 0,
    totalGoalAllocated: 0,
    generalSavings: 0,
    goalsCount: 0,
  });
  const [goals, setGoals] = useState([]);
  const [history, setHistory] = useState([]);
  const [historyFilter, setHistoryFilter] = useState('all');

  const [hideGoalPromo, setHideGoalPromo] = useState(() => {
    return localStorage.getItem('hide_savings_goal_promo') === 'true';
  });

  // Modal States
  const [isDepositModalOpen, setIsDepositModalOpen] = useState(false);
  const [isWithdrawModalOpen, setIsWithdrawModalOpen] = useState(false);
  const [isGoalModalOpen, setIsGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState(null);

  // Form States
  const [depositForm, setDepositForm] = useState({
    amount: '',
    date: new Date().toISOString().split('T')[0],
    note: '',
    goalId: '',
  });

  const [withdrawForm, setWithdrawForm] = useState({
    amount: '',
    date: new Date().toISOString().split('T')[0],
    note: '',
    goalId: '',
  });

  const [goalForm, setGoalForm] = useState({
    name: '',
    targetAmount: '',
    category: 'Other',
    icon: 'piggy-bank',
    targetDate: '',
    description: '',
    initialAmount: '',
  });

  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, type: '', data: null, title: '', message: '' });

  const fetchData = async () => {
    try {
      setLoading(true);
      const [balRes, goalsRes, histRes] = await Promise.all([
        api.get('/savings/balance'),
        api.get('/savings/goals'),
        api.get('/savings/history', {
          params: {
            type: historyFilter !== 'all' ? historyFilter : undefined,
          },
        }),
      ]);

      setBalanceData(balRes.data);
      setGoals(goalsRes.data.goals || []);
      setHistory(histRes.data.transactions || []);
    } catch (err) {
      console.error('Failed to fetch savings data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [historyFilter]);

  const dismissPromo = () => {
    setHideGoalPromo(true);
    localStorage.setItem('hide_savings_goal_promo', 'true');
  };

  const handleOpenDeposit = (targetGoalId = '') => {
    setDepositForm({
      amount: '',
      date: new Date().toISOString().split('T')[0],
      note: '',
      goalId: targetGoalId,
    });
    setFormError('');
    setIsDepositModalOpen(true);
  };

  const handleOpenWithdraw = (targetGoalId = '') => {
    setWithdrawForm({
      amount: '',
      date: new Date().toISOString().split('T')[0],
      note: '',
      goalId: targetGoalId,
    });
    setFormError('');
    setIsWithdrawModalOpen(true);
  };

  const handleSubmitDeposit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!depositForm.amount || Number(depositForm.amount) <= 0) {
      setFormError('Please enter a valid deposit amount greater than 0');
      return;
    }

    try {
      setFormSubmitting(true);
      await api.post('/savings/deposit', {
        ...depositForm,
        goalId: depositForm.goalId || null,
      });
      showSuccess(`Savings deposit of ${formatCurrency(depositForm.amount, currency)} recorded`);
      setIsDepositModalOpen(false);
      fetchData();
    } catch (err) {
      setFormError(err.message || 'Deposit failed');
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleSubmitWithdraw = async (e) => {
    e.preventDefault();
    setFormError('');

    const num = Number(withdrawForm.amount);
    if (!num || num <= 0) {
      setFormError('Please enter a valid withdrawal amount greater than 0');
      return;
    }

    if (num > balanceData.balance) {
      setFormError(`Cannot withdraw more than total savings balance (${formatCurrency(balanceData.balance, currency)})`);
      return;
    }

    try {
      setFormSubmitting(true);
      await api.post('/savings/withdraw', {
        ...withdrawForm,
        goalId: withdrawForm.goalId || null,
      });
      showSuccess(`Withdrawal of ${formatCurrency(withdrawForm.amount, currency)} recorded`);
      setIsWithdrawModalOpen(false);
      fetchData();
    } catch (err) {
      setFormError(err.message || 'Withdrawal failed');
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleOpenCreateGoal = () => {
    setEditingGoal(null);
    setGoalForm({
      name: '',
      targetAmount: '',
      category: 'Other',
      icon: 'piggy-bank',
      targetDate: '',
      description: '',
      initialAmount: '',
    });
    setFormError('');
    setIsGoalModalOpen(true);
  };

  const handleOpenEditGoal = (goal) => {
    setEditingGoal(goal);
    setGoalForm({
      name: goal.name,
      targetAmount: goal.targetAmount,
      category: goal.category || 'Other',
      icon: goal.icon || 'piggy-bank',
      targetDate: goal.targetDate ? goal.targetDate.split('T')[0] : '',
      description: goal.description || '',
      initialAmount: '',
    });
    setFormError('');
    setIsGoalModalOpen(true);
  };

  const handleSubmitGoal = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!goalForm.name || !goalForm.targetAmount) {
      setFormError('Goal name and target amount are required');
      return;
    }

    try {
      setFormSubmitting(true);
      if (editingGoal) {
        await api.put(`/savings/goals/${editingGoal._id}`, goalForm);
        showSuccess('Goal updated');
      } else {
        await api.post('/savings/goals', goalForm);
        showSuccess('Goal created');
      }
      setIsGoalModalOpen(false);
      fetchData();
    } catch (err) {
      setFormError(err.message || 'Failed to save goal');
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleDeleteGoal = (goal) => {
    setConfirmModal({
      isOpen: true,
      type: 'goal',
      data: goal,
      title: 'Delete Savings Goal',
      message: `Delete goal "${goal.name}"? Accumulated savings (${formatCurrency(goal.currentAmount, currency)}) will remain safely in General Savings.`,
    });
  };

  const handleToggleGoalStatus = async (goalId) => {
    try {
      await api.patch(`/savings/goals/${goalId}/toggle-status`);
      fetchData();
    } catch (err) {
      showError(err.message || 'Failed to update goal status');
    }
  };

  const handleDeleteTransaction = (id) => {
    setConfirmModal({
      isOpen: true,
      type: 'transaction',
      data: id,
      title: 'Delete Savings Record',
      message: 'Delete this savings transaction record?',
    });
  };

  const handleConfirmAction = async () => {
    if (!confirmModal.data) return;
    try {
      if (confirmModal.type === 'goal') {
        await api.delete(`/savings/goals/${confirmModal.data._id}`);
        showSuccess('Goal deleted. Balance transferred to General Savings.');
      } else if (confirmModal.type === 'transaction') {
        await api.delete(`/savings/${confirmModal.data}`);
        showSuccess('Transaction removed');
      }
      fetchData();
    } catch (err) {
      showError(err.message || 'Action failed');
    } finally {
      setConfirmModal({ isOpen: false, type: '', data: null, title: '', message: '' });
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            Savings Vault
          </h1>
          <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
            Independent wealth vault • Deposits, withdrawals and optional target tracking
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => handleOpenDeposit()}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--color-primary-text)] font-semibold text-xs tracking-wide transition-colors active:scale-95 shadow-sm cursor-pointer"
          >
            <ArrowDownLeft className="w-4 h-4" />
            <span>Add Savings</span>
          </button>

          <button
            onClick={() => handleOpenWithdraw()}
            disabled={balanceData.balance <= 0}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--color-surface)] hover:bg-[var(--color-surface-2)] text-[var(--color-text)] border border-[#2e2e2e] font-semibold text-xs tracking-wide transition-colors disabled:opacity-40 cursor-pointer"
          >
            <ArrowUpRight className="w-4 h-4 text-[var(--color-expense)]" />
            <span>Withdraw</span>
          </button>

          <button
            onClick={handleOpenCreateGoal}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--color-bg)] hover:bg-[var(--color-surface-2)] text-[var(--color-text-muted)] hover:text-white border border-[#2e2e2e] text-xs font-semibold transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[var(--color-primary)]" />
            <span>Create Goal</span>
          </button>
        </div>
      </div>

      {/* Top Balances Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Savings Balance"
          value={formatMoney(balanceData.balance, currency)}
          subtitle="Independent accumulated vault"
          icon={PiggyBank}
          variant="blue"
        />

        <StatCard
          title="General Savings"
          value={formatMoney(balanceData.generalSavings, currency)}
          subtitle="Unallocated liquid reserve"
          icon={Layers}
        />

        <StatCard
          title="Total Deposited"
          value={formatMoney(balanceData.totalDeposits, currency)}
          subtitle="All-time savings additions"
          icon={ArrowDownLeft}
        />

        <StatCard
          title="Total Withdrawn"
          value={formatMoney(balanceData.totalWithdrawals, currency)}
          subtitle="All-time savings withdrawals"
          icon={ArrowUpRight}
        />
      </div>

      {/* SECTION: SAVINGS GOALS (OPTIONAL) */}
      {goals.length === 0 ? (
        !hideGoalPromo && (
          <div className="p-4 sm:p-5 rounded-xl bg-[var(--color-surface)] border border-[#2a2a2a] shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-[var(--color-bg)] border border-[#2e2e2e] flex items-center justify-center text-[var(--color-primary)] shrink-0 mt-0.5">
                <Target className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white tracking-tight">
                  Saving for something specific?
                </h3>
                <p className="text-xs text-[var(--color-text-muted)] mt-0.5 max-w-xl leading-relaxed">
                  Create an optional savings goal to track your milestone towards a purchase or emergency buffer.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
              <button
                onClick={handleOpenCreateGoal}
                className="px-3.5 py-1.5 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--color-primary-text)] font-semibold text-xs transition-colors cursor-pointer"
              >
                Create Goal
              </button>
              <button
                onClick={dismissPromo}
                className="text-xs text-[var(--color-text-muted)] hover:text-white px-2 py-1.5 transition-colors"
              >
                Dismiss
              </button>
            </div>
          </div>
        )
      ) : (
        <div className="space-y-3.5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-white tracking-tight">
                Savings Goals ({goals.length})
              </h2>
              <p className="text-xs text-[var(--color-text-muted)]">
                Milestones allocated from your savings vault
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {goals.map((goal) => (
              <SavingsGoalCard
                key={goal._id}
                goal={goal}
                GoalIcon={getGoalIconComponent(goal.icon)}
                currency={currency}
                formatMoney={formatMoney}
                onToggleStatus={handleToggleGoalStatus}
                onEdit={handleOpenEditGoal}
                onDelete={handleDeleteGoal}
                onAddMoney={handleOpenDeposit}
                onWithdraw={handleOpenWithdraw}
              />
            ))}
          </div>
        </div>
      )}

      {/* SAVINGS TRANSACTION HISTORY */}
      <div className="p-4 sm:p-5 rounded-xl bg-[var(--color-surface)] border border-[#262626] shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-white tracking-tight">
              Savings Transaction History
            </h3>
            <p className="text-xs text-[var(--color-text-muted)]">
              Log of all deposits, goal allocations and withdrawals
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            {['all', 'deposit', 'withdrawal'].map((filterKey) => (
              <button
                key={filterKey}
                onClick={() => setHistoryFilter(filterKey)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold capitalize transition-colors cursor-pointer ${
                  historyFilter === filterKey
                    ? 'bg-[var(--color-primary)] text-[var(--color-primary-text)]'
                    : 'bg-[var(--color-bg)] text-[var(--color-text-muted)] hover:text-white border border-[#2a2a2a]'
                }`}
              >
                {filterKey}
              </button>
            ))}
          </div>
        </div>

        {history.length === 0 ? (
          <EmptyState
            icon={PiggyBank}
            title="No savings transactions recorded"
            description="Start building your savings vault by making your first deposit into General Savings or an optional Goal."
            actionText="Add Savings Now"
            onAction={() => handleOpenDeposit()}
          />
        ) : (
          <div className="divide-y divide-[#262626]">
            {history.map((tx) => {
              const isDeposit = tx.type === 'deposit';

              return (
                <div
                  key={tx._id}
                  className="py-3 flex items-center justify-between hover:bg-[var(--color-bg)] px-2 rounded-lg transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
                        isDeposit
                          ? 'bg-[#142318] text-[#22c55e] border-[#22c55e]/20'
                          : 'bg-[#291414] text-[var(--color-expense)] border-[var(--color-expense)]/20'
                      }`}
                    >
                      {isDeposit ? (
                        <ArrowDownLeft className="w-3.5 h-3.5" />
                      ) : (
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-semibold text-white truncate">
                        {tx.note || (isDeposit ? 'Deposit' : 'Withdrawal')}
                      </p>
                      <p className="text-[11px] text-[var(--color-text-muted)]">
                        {tx.goalId ? `Goal: ${tx.goalId.name}` : 'General Savings'} • {formatDate(tx.date)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`text-xs sm:text-sm font-bold ${
                        isDeposit ? 'text-[#22c55e]' : 'text-[var(--color-expense)]'
                      }`}
                    >
                      {isDeposit ? '+' : '-'} {formatMoney(tx.amount, currency)}
                    </span>
                    <button
                      onClick={() => handleDeleteTransaction(tx._id)}
                      className="p-1 rounded text-[#6b7280] hover:text-[var(--color-expense)] transition-colors"
                      title="Delete record"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* DEPOSIT MODAL */}
      <Modal
        isOpen={isDepositModalOpen}
        onClose={() => setIsDepositModalOpen(false)}
        title="Add to Savings"
        subtitle="Deposit funds into General Savings or an optional Goal"
      >
        {formError && (
          <div className="mb-4 p-2.5 rounded-lg bg-[#241414] border border-[var(--color-expense)]/30 text-[var(--color-expense)] text-xs">
            {formError}
          </div>
        )}

        <form onSubmit={handleSubmitDeposit} className="space-y-3.5">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
              Deposit Amount ({currency})
            </label>
            <input
              type="number"
              step="any"
              min="0.01"
              value={depositForm.amount}
              onChange={(e) => setDepositForm({ ...depositForm, amount: e.target.value })}
              placeholder="0.00"
              required
              className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--color-primary)]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
              Destination / Allocation
            </label>
            <select
              value={depositForm.goalId}
              onChange={(e) => setDepositForm({ ...depositForm, goalId: e.target.value })}
              className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--color-primary)] cursor-pointer"
            >
              <option value="" className="bg-[var(--color-surface)]">General Savings (No Goal)</option>
              {goals.map((g) => (
                <option key={g._id} value={g._id} className="bg-[var(--color-surface)]">
                  Goal: {g.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
              Date
            </label>
            <input
              type="date"
              value={depositForm.date}
              onChange={(e) => setDepositForm({ ...depositForm, date: e.target.value })}
              required
              className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--color-primary)]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
              Note (Optional)
            </label>
            <input
              type="text"
              value={depositForm.note}
              onChange={(e) => setDepositForm({ ...depositForm, note: e.target.value })}
              placeholder="e.g. Monthly transfer, Bonus savings"
              className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--color-primary)]"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsDepositModalOpen(false)}
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-[var(--color-text-muted)] bg-[var(--color-surface-2)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={formSubmitting}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--color-primary-text)] transition-colors cursor-pointer"
            >
              {formSubmitting ? 'Saving...' : 'Confirm Deposit'}
            </button>
          </div>
        </form>
      </Modal>

      {/* WITHDRAW MODAL */}
      <Modal
        isOpen={isWithdrawModalOpen}
        onClose={() => setIsWithdrawModalOpen(false)}
        title="Withdraw from Savings"
        subtitle={`Available savings: ${formatMoney(balanceData.balance, currency)}`}
      >
        {formError && (
          <div className="mb-4 p-2.5 rounded-lg bg-[#241414] border border-[var(--color-expense)]/30 text-[var(--color-expense)] text-xs">
            {formError}
          </div>
        )}

        <form onSubmit={handleSubmitWithdraw} className="space-y-3.5">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
              Withdrawal Amount ({currency})
            </label>
            <input
              type="number"
              step="any"
              min="0.01"
              max={balanceData.balance}
              value={withdrawForm.amount}
              onChange={(e) => setWithdrawForm({ ...withdrawForm, amount: e.target.value })}
              placeholder="0.00"
              required
              className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--color-expense)]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
              Withdraw From
            </label>
            <select
              value={withdrawForm.goalId}
              onChange={(e) => setWithdrawForm({ ...withdrawForm, goalId: e.target.value })}
              className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--color-expense)] cursor-pointer"
            >
              <option value="" className="bg-[var(--color-surface)]">General Savings</option>
              {goals
                .filter((g) => g.currentAmount > 0)
                .map((g) => (
                  <option key={g._id} value={g._id} className="bg-[var(--color-surface)]">
                    Goal: {g.name} ({formatCurrency(g.currentAmount, currency)})
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
              Date
            </label>
            <input
              type="date"
              value={withdrawForm.date}
              onChange={(e) => setWithdrawForm({ ...withdrawForm, date: e.target.value })}
              required
              className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--color-expense)]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
              Note (Optional)
            </label>
            <input
              type="text"
              value={withdrawForm.note}
              onChange={(e) => setWithdrawForm({ ...withdrawForm, note: e.target.value })}
              placeholder="e.g. Emergency use, laptop purchase"
              className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--color-expense)]"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsWithdrawModalOpen(false)}
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-[var(--color-text-muted)] bg-[var(--color-surface-2)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={formSubmitting}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[var(--color-expense)] hover:bg-[#dc2626] text-white transition-colors cursor-pointer"
            >
              {formSubmitting ? 'Processing...' : 'Confirm Withdrawal'}
            </button>
          </div>
        </form>
      </Modal>

      {/* CREATE / EDIT GOAL MODAL */}
      <Modal
        isOpen={isGoalModalOpen}
        onClose={() => setIsGoalModalOpen(false)}
        title={editingGoal ? 'Edit Savings Goal' : 'Create Optional Savings Goal'}
        subtitle="Define a target for your purchases or safety funds"
      >
        {formError && (
          <div className="mb-4 p-2.5 rounded-lg bg-[#241414] border border-[var(--color-expense)]/30 text-[var(--color-expense)] text-xs">
            {formError}
          </div>
        )}

        <form onSubmit={handleSubmitGoal} className="space-y-3.5">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
              Goal Name
            </label>
            <input
              type="text"
              value={goalForm.name}
              onChange={(e) => setGoalForm({ ...goalForm, name: e.target.value })}
              placeholder="e.g. MacBook Pro, Trip, Emergency Buffer"
              required
              className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--color-primary)]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                Target Amount ({currency})
              </label>
              <input
                type="number"
                step="any"
                min="1"
                value={goalForm.targetAmount}
                onChange={(e) => setGoalForm({ ...goalForm, targetAmount: e.target.value })}
                placeholder="100000"
                required
                className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--color-primary)]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                Category
              </label>
              <select
                value={goalForm.category}
                onChange={(e) => setGoalForm({ ...goalForm, category: e.target.value })}
                className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--color-primary)] cursor-pointer"
              >
                {GOAL_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat} className="bg-[var(--color-surface)]">
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                Target Date (Optional)
              </label>
              <input
                type="date"
                value={goalForm.targetDate}
                onChange={(e) => setGoalForm({ ...goalForm, targetDate: e.target.value })}
                className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--color-primary)]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                Icon
              </label>
              <select
                value={goalForm.icon}
                onChange={(e) => setGoalForm({ ...goalForm, icon: e.target.value })}
                className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--color-primary)] cursor-pointer"
              >
                {GOAL_ICONS.map((i) => (
                  <option key={i.id} value={i.id} className="bg-[var(--color-surface)]">
                    {i.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {!editingGoal && (
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                Initial Deposit Amount (Optional)
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={goalForm.initialAmount}
                onChange={(e) => setGoalForm({ ...goalForm, initialAmount: e.target.value })}
                placeholder="0.00"
                className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--color-primary)]"
              />
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
              Description (Optional)
            </label>
            <textarea
              rows={2}
              value={goalForm.description}
              onChange={(e) => setGoalForm({ ...goalForm, description: e.target.value })}
              placeholder="Notes or details..."
              className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--color-primary)] resize-none"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsGoalModalOpen(false)}
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-[var(--color-text-muted)] bg-[var(--color-surface-2)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={formSubmitting}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--color-primary-text)] transition-colors cursor-pointer"
            >
              {formSubmitting ? 'Saving...' : editingGoal ? 'Update Goal' : 'Create Goal'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Confirmation Modal */}
      <ConfirmModal
        isOpen={confirmModal.isOpen}
        onClose={() => setConfirmModal({ isOpen: false, type: '', data: null, title: '', message: '' })}
        onConfirm={handleConfirmAction}
        title={confirmModal.title}
        message={confirmModal.message}
        confirmText="Confirm Delete"
        isDanger={true}
      />
    </div>
  );
};

export default SavingsPage;
