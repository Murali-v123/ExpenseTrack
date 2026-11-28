import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Wallet,
  TrendingDown,
  TrendingUp,
  PiggyBank,
  Plus,
  ArrowUpRight,
  ArrowDownLeft,
  ChevronRight,
  Sparkles,
  Loader2,
  PieChart as PieIcon,
  Eye,
  EyeOff,
  SlidersHorizontal,
  Lightbulb,
  Edit2,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { usePrivacy } from '../context/PrivacyContext';
import { useToast } from '../context/ToastContext';
import { formatDate } from '../utils/currency';
import MonthSelector from '../components/common/MonthSelector';
import StatCard from '../components/common/StatCard';
import AlertBanner from '../components/common/AlertBanner';
import QuickAddModal from '../components/QuickAddModal';
import Modal from '../components/common/Modal';

const DEFAULT_PREFS = {
  visibleCards: ['availableBalance', 'totalSavings', 'monthlyIncome', 'monthlyExpenses'],
  visibleSections: {
    insights: true,
    trends: true,
    categories: true,
    goals: true,
    recent: true,
  },
};

const DashboardPage = () => {
  const { user, updateOpeningBalance } = useAuth();
  const currency = user?.currency || 'INR';
  const { privacyMode, togglePrivacyMode, formatMoney } = usePrivacy();
  const { showSuccess, showError } = useToast();

  const now = new Date();
  const [selectedDate, setSelectedDate] = useState({
    month: now.getMonth() + 1,
    year: now.getFullYear(),
  });

  const [loading, setLoading] = useState(true);
  const [dashboardData, setDashboardData] = useState(null);
  const [goalPromptDismissed, setGoalPromptDismissed] = useState(() => {
    return localStorage.getItem('dismiss_goal_prompt') === 'true';
  });

  // Modals
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [isCustomizeOpen, setIsCustomizeOpen] = useState(false);
  const [isOpeningBalanceModalOpen, setIsOpeningBalanceModalOpen] = useState(false);
  const [openingBalanceInput, setOpeningBalanceInput] = useState('');
  const [isSavingOpeningBalance, setIsSavingOpeningBalance] = useState(false);

  // Preferences
  const [prefs, setPrefs] = useState(() => {
    try {
      const saved = localStorage.getItem('expensetrack_dashboard_prefs');
      if (saved) return JSON.parse(saved);
    } catch {}
    return user?.dashboardPreferences || DEFAULT_PREFS;
  });

  const fetchDashboard = async () => {
    try {
      setLoading(true);
      const { data } = await api.get('/analytics/dashboard', {
        params: {
          month: selectedDate.month,
          year: selectedDate.year,
        },
      });
      setDashboardData(data);
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, [selectedDate]);

  const dismissPrompt = () => {
    setGoalPromptDismissed(true);
    localStorage.setItem('dismiss_goal_prompt', 'true');
  };

  const toggleCardPref = (cardId) => {
    setPrefs((prev) => {
      const exists = prev.visibleCards.includes(cardId);
      const nextCards = exists
        ? prev.visibleCards.filter((id) => id !== cardId)
        : [...prev.visibleCards, cardId];
      return { ...prev, visibleCards: nextCards };
    });
  };

  const toggleSectionPref = (secKey) => {
    setPrefs((prev) => ({
      ...prev,
      visibleSections: {
        ...prev.visibleSections,
        [secKey]: !prev.visibleSections[secKey],
      },
    }));
  };

  const savePreferences = async () => {
    localStorage.setItem('expensetrack_dashboard_prefs', JSON.stringify(prefs));
    try {
      await api.put('/auth/preferences', { dashboardPreferences: prefs });
      showSuccess('Dashboard layout saved');
      setIsCustomizeOpen(false);
    } catch (err) {
      setIsCustomizeOpen(false);
    }
  };

  const handleSaveOpeningBalance = async (e) => {
    e.preventDefault();
    const num = Number(openingBalanceInput);
    if (isNaN(num) || num < 0) {
      showError('Opening balance must be 0 or greater');
      return;
    }
    try {
      setIsSavingOpeningBalance(true);
      await updateOpeningBalance(num);
      showSuccess('Opening baseline updated successfully');
      setIsOpeningBalanceModalOpen(false);
      fetchDashboard();
    } catch (err) {
      showError(err.response?.data?.message || 'Failed to update opening baseline');
    } finally {
      setIsSavingOpeningBalance(false);
    }
  };

  if (loading && !dashboardData) {
    return (
      <div className="flex items-center justify-center min-h-[60vh] text-[#9ca3af]">
        <Loader2 className="w-6 h-6 text-[#10b981] animate-spin mr-3" />
        <span className="text-xs font-medium">Loading financial metrics...</span>
      </div>
    );
  }

  const balances = dashboardData?.balances || {
    availableBalance: 0,
    totalSavingsBalance: 0,
    openingBalance: 0,
    totalIncomeAllTime: 0,
    totalExpensesAllTime: 0,
  };

  const monthly = dashboardData?.monthlySummary || {
    income: 0,
    expenses: 0,
    netSavings: 0,
    budget: 0,
    remainingBudget: 0,
    budgetUsagePercent: 0,
    isNearBudget: false,
    isOverBudget: false,
  };

  const trends = dashboardData?.trends || [];
  const categories = dashboardData?.categoryBreakdown || [];
  const recent = dashboardData?.recentTransactions || [];
  const goals = dashboardData?.goals || [];
  const hasGoals = dashboardData?.hasGoals;
  const insights = dashboardData?.insights || [];

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      {/* Top Header with Month Selector, Quick Add, Privacy Toggle & Customize */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            Financial Dashboard
          </h1>
          <p className="text-xs text-[#9ca3af] mt-0.5">
            Independent cash flow and savings oversight
          </p>
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap">
          <MonthSelector
            month={selectedDate.month}
            year={selectedDate.year}
            onChange={setSelectedDate}
          />

          {/* Privacy Toggle */}
          <button
            onClick={togglePrivacyMode}
            className={`p-2 sm:px-3 sm:py-2 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              privacyMode
                ? 'bg-[#1c1c1c] border-[#10b981]/40 text-white'
                : 'bg-[#1a1a1a] border-[#2a2a2a] text-[#9ca3af] hover:text-white'
            }`}
            title={privacyMode ? 'Disable Privacy Mode' : 'Enable Privacy Mode'}
          >
            {privacyMode ? <EyeOff className="w-3.5 h-3.5 text-[#10b981]" /> : <Eye className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{privacyMode ? 'Masked' : 'Privacy'}</span>
          </button>

          {/* Customize Layout */}
          <button
            onClick={() => setIsCustomizeOpen(true)}
            className="p-2 sm:px-3 sm:py-2 rounded-lg bg-[#1a1a1a] border border-[#2a2a2a] text-[#9ca3af] hover:text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
            title="Customize Dashboard"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Customize</span>
          </button>

          {/* Quick Add Button */}
          <button
            onClick={() => setIsQuickAddOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#10b981] hover:bg-[#34d399] text-[#0b1f17] font-semibold text-xs tracking-wide transition-colors active:scale-95 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Quick Add</span>
          </button>
        </div>
      </div>

      {/* Budget Warning Banner */}
      {monthly.isOverBudget && (
        <AlertBanner
          type="danger"
          title="Monthly Expense Budget Exceeded"
          message={`You have spent ${formatMoney(monthly.expenses, currency)} against your budget limit of ${formatMoney(monthly.budget, currency)}.`}
          action="Review Expenses"
          onAction={() => window.location.assign('/expenses')}
        />
      )}
      {monthly.isNearBudget && !monthly.isOverBudget && (
        <AlertBanner
          type="warning"
          title="Budget Limit Approaching"
          message={`You have consumed ${monthly.budgetUsagePercent}% of your monthly budget limit (${formatMoney(monthly.remainingBudget, currency)} remaining).`}
        />
      )}

      {/* Core Balances & Telemetry Cards */}
      {prefs.visibleCards.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {prefs.visibleCards.includes('availableBalance') && (
            <StatCard
              title="Available Balance"
              value={formatMoney(balances.availableBalance, currency)}
              subtitle="Monthly Income − Monthly Expenses"
              icon={Wallet}
              variant={balances.availableBalance < 0 ? 'amber' : 'emerald'}
            />
          )}

          {prefs.visibleCards.includes('totalSavings') && (
            <StatCard
              title="Total Savings"
              value={formatMoney(balances.totalSavingsBalance, currency)}
              subtitle="Independent balance (Deposits − Withdrawals)"
              icon={PiggyBank}
              variant="blue"
            />
          )}

          {prefs.visibleCards.includes('monthlyIncome') && (
            <StatCard
              title="Monthly Income"
              value={formatMoney(monthly.income, currency)}
              subtitle="Recorded in selected month"
              icon={TrendingUp}
              variant="default"
            />
          )}

          {prefs.visibleCards.includes('monthlyExpenses') && (
            <StatCard
              title="Monthly Expenses"
              value={formatMoney(monthly.expenses, currency)}
              subtitle={monthly.budget > 0 ? `${monthly.budgetUsagePercent}% of budget limit` : 'Recorded in selected month'}
              icon={TrendingDown}
              variant={monthly.isOverBudget ? 'amber' : 'default'}
            />
          )}
        </div>
      )}

      {/* Deterministic Financial Insights */}
      {prefs.visibleSections.insights && insights.length > 0 && (
        <div className="p-4 sm:p-5 rounded-xl bg-[#1a1a1a] border border-[#262626] shadow-sm space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#10b981]">
            <Lightbulb className="w-4 h-4" />
            <span>Financial Telemetry</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {insights.map((ins, idx) => (
              <div
                key={idx}
                className="p-3.5 rounded-lg bg-[#141414] border border-[#262626] flex flex-col justify-between"
              >
                <span className="text-xs font-semibold text-white">{ins.title}</span>
                <p className="text-xs text-[#9ca3af] mt-1 leading-relaxed">{ins.message}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Monthly Cash Flow Chart & Category Breakdown */}
      {(prefs.visibleSections.trends || prefs.visibleSections.categories) && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {prefs.visibleSections.trends && (
            <div className={`${prefs.visibleSections.categories ? 'lg:col-span-2' : 'lg:col-span-3'} p-4 sm:p-5 rounded-xl bg-[#1a1a1a] border border-[#262626] shadow-sm`}>
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-bold text-white tracking-tight">Spending & Income Trend</h3>
                  <p className="text-xs text-[#808080]">Past 6 months comparison</p>
                </div>
                <div className="flex items-center gap-3.5 text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#22c55e]" />
                    <span className="text-[#9ca3af]">Income</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#ef4444]" />
                    <span className="text-[#9ca3af]">Expense</span>
                  </div>
                </div>
              </div>

              <div className="h-60 sm:h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trends} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="incomeGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#22c55e" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#22c55e" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="expenseGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#ef4444" stopOpacity={0.2} />
                        <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="monthName" stroke="#525252" fontSize={11} tickLine={false} />
                    <YAxis
                      stroke="#525252"
                      fontSize={11}
                      tickLine={false}
                      tickFormatter={(val) => (privacyMode ? '•••' : val >= 1000 ? `${val / 1000}k` : val)}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          return (
                            <div className="bg-[#141414] border border-[#2e2e2e] p-2.5 rounded-lg shadow-lg text-xs space-y-1">
                              <p className="font-semibold text-white">{payload[0]?.payload?.monthName}</p>
                              <p className="text-[#22c55e]">
                                Income: {formatMoney(payload[0]?.value, currency)}
                              </p>
                              <p className="text-[#ef4444]">
                                Expense: {formatMoney(payload[1]?.value, currency)}
                              </p>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="income"
                      stroke="#22c55e"
                      strokeWidth={1.5}
                      fillOpacity={1}
                      fill="url(#incomeGrad)"
                    />
                    <Area
                      type="monotone"
                      dataKey="expense"
                      stroke="#ef4444"
                      strokeWidth={1.5}
                      fillOpacity={1}
                      fill="url(#expenseGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {prefs.visibleSections.categories && (
            <div className={`${!prefs.visibleSections.trends ? 'lg:col-span-3' : ''} p-4 sm:p-5 rounded-xl bg-[#1a1a1a] border border-[#262626] shadow-sm flex flex-col`}>
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-bold text-white tracking-tight">Category Breakdown</h3>
                  <p className="text-xs text-[#808080]">Selected month distribution</p>
                </div>
                <Link
                  to="/expenses"
                  className="text-xs font-semibold text-[#10b981] hover:text-[#34d399] flex items-center gap-1"
                >
                  <span>View All</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              {categories.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-6 text-[#808080]">
                  <PieIcon className="w-8 h-8 text-[#525252] mb-2" />
                  <p className="text-xs">No expenses recorded for this month</p>
                </div>
              ) : (
                <div className="space-y-3 flex-1 overflow-y-auto pr-1">
                  {categories.slice(0, 5).map((cat) => (
                    <div key={cat.category} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#f5f5f5]">{cat.category}</span>
                        <span className="text-[#9ca3af] font-semibold">
                          {formatMoney(cat.amount, currency)} ({cat.percentage}%)
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-[#262626] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#10b981]"
                          style={{ width: `${Math.min(100, cat.percentage)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* OPTIONAL SAVINGS GOALS SECTION */}
      {prefs.visibleSections.goals && (
        hasGoals ? (
          <div className="p-4 sm:p-5 rounded-xl bg-[#1a1a1a] border border-[#262626] shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-bold text-white tracking-tight">Savings Goals Overview</h3>
                <p className="text-xs text-[#808080]">Target milestones</p>
              </div>
              <Link
                to="/savings"
                className="text-xs font-semibold text-[#10b981] hover:text-[#34d399] flex items-center gap-1"
              >
                <span>Manage Vault</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {goals.map((g) => (
                <div
                  key={g._id}
                  className="p-3.5 rounded-lg bg-[#141414] border border-[#262626] flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold text-white truncate max-w-[140px]">{g.name}</span>
                      <span
                        className={`text-[10px] uppercase font-bold px-1.5 py-0.5 rounded ${
                          g.status === 'completed'
                            ? 'bg-[#1e2e21] text-[#22c55e] border border-[#22c55e]/30'
                            : 'bg-[#1a2538] text-[#3b82f6] border border-[#3b82f6]/30'
                        }`}
                      >
                        {g.status}
                      </span>
                    </div>
                    <p className="text-base font-bold text-white">
                      {formatMoney(g.currentAmount, currency)}
                    </p>
                    <p className="text-[11px] text-[#808080]">Target: {formatMoney(g.targetAmount, currency)}</p>
                  </div>

                  <div className="mt-3">
                    <div className="flex justify-between text-[10px] text-[#808080] mb-1">
                      <span>Progress</span>
                      <span className="font-semibold text-[#9ca3af]">{g.progressPercentage}%</span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[#262626] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#3b82f6]"
                        style={{ width: `${Math.min(100, g.progressPercentage)}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          !goalPromptDismissed && (
            <div className="p-4 rounded-xl bg-[#141414] border border-[#2e2e2e] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-lg bg-[#1c1c1c] text-[#10b981] border border-[#333333] shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs sm:text-sm font-semibold text-white">
                    Optional: Set up a targeted savings goal
                  </h4>
                  <p className="text-xs text-[#9ca3af] mt-0.5 max-w-xl">
                    ExpenseTrack works completely with or without goals. You can record general savings at any time.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                <Link
                  to="/savings"
                  className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-[#10b981] hover:bg-[#34d399] text-[#0b1f17] transition-colors"
                >
                  Create Goal
                </Link>
                <button
                  onClick={dismissPrompt}
                  className="text-xs text-[#808080] hover:text-white px-2 py-1.5 transition-colors"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )
        )
      )}

      {/* Recent Transactions List */}
      {prefs.visibleSections.recent && (
        <div className="p-4 sm:p-5 rounded-xl bg-[#1a1a1a] border border-[#262626] shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-white tracking-tight">Recent Activity</h3>
              <p className="text-xs text-[#808080]">Latest income, expenses, and savings records</p>
            </div>
            <Link
              to="/search"
              className="text-xs font-medium px-2.5 py-1 rounded-lg bg-[#141414] hover:bg-[#222222] border border-[#2a2a2a] text-[#9ca3af] transition-colors"
            >
              Search All
            </Link>
          </div>

          {recent.length === 0 ? (
            <div className="p-6 text-center text-[#808080] text-xs">
              No transactions recorded yet. Record your income, expenses, or savings above.
            </div>
          ) : (
            <div className="divide-y divide-[#262626]">
              {recent.map((item) => {
                const isIncome = item.type === 'income';
                const isExpense = item.type === 'expense';
                const isSavingsDeposit = item.type === 'savings' && item.savingsType === 'deposit';

                return (
                  <div
                    key={`${item.type}-${item._id}`}
                    className="py-3 flex items-center justify-between hover:bg-[#141414] px-2 rounded-lg transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                          isIncome
                            ? 'bg-[#142318] text-[#22c55e] border border-[#22c55e]/20'
                            : isExpense
                            ? 'bg-[#291414] text-[#ef4444] border border-[#ef4444]/20'
                            : isSavingsDeposit
                            ? 'bg-[#141d2e] text-[#3b82f6] border border-[#3b82f6]/20'
                            : 'bg-[#261f14] text-[#f59e0b] border border-[#f59e0b]/20'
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
                        <p className="text-xs sm:text-sm font-semibold text-white truncate">{item.title}</p>
                        <p className="text-[11px] text-[#808080]">
                          {item.category} • {formatDate(item.date)}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span
                        className={`text-xs sm:text-sm font-bold ${
                          isIncome
                            ? 'text-[#22c55e]'
                            : isExpense
                            ? 'text-[#ef4444]'
                            : isSavingsDeposit
                            ? 'text-[#3b82f6]'
                            : 'text-[#f59e0b]'
                        }`}
                      >
                        {isIncome ? '+' : isExpense ? '-' : isSavingsDeposit ? '+ ' : '- '}
                        {formatMoney(item.amount, currency)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Quick Add Modal */}
      <QuickAddModal
        isOpen={isQuickAddOpen}
        onClose={() => setIsQuickAddOpen(false)}
        onSuccess={fetchDashboard}
      />

      {/* Dashboard Customization Modal */}
      <Modal
        isOpen={isCustomizeOpen}
        onClose={() => setIsCustomizeOpen(false)}
        title="Customize Dashboard"
        subtitle="Select which summary telemetry cards and analytical widgets appear"
      >
        <div className="space-y-4">
          <div>
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#808080] mb-2">
              Summary Cards
            </h4>
            <div className="space-y-1.5">
              {[
                { id: 'availableBalance', label: 'Available Balance (Monthly Income − Expenses)' },
                { id: 'totalSavings', label: 'Total Savings (Independent Vault Balance)' },
                { id: 'monthlyIncome', label: 'Monthly Income (Selected month)' },
                { id: 'monthlyExpenses', label: 'Monthly Expenses (Selected month)' },
              ].map((card) => (
                <label
                  key={card.id}
                  className="flex items-center justify-between p-2.5 rounded-lg bg-[#141414] border border-[#262626] cursor-pointer"
                >
                  <span className="text-xs font-medium text-white">{card.label}</span>
                  <input
                    type="checkbox"
                    checked={prefs.visibleCards.includes(card.id)}
                    onChange={() => toggleCardPref(card.id)}
                    className="w-4 h-4 accent-[#10b981] rounded cursor-pointer"
                  />
                </label>
              ))}
            </div>
          </div>

          <div>
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#808080] mb-2">
              Dashboard Sections
            </h4>
            <div className="space-y-1.5">
              {[
                { id: 'insights', label: 'Financial Telemetry Insights' },
                { id: 'trends', label: 'Spending & Income Trend Chart' },
                { id: 'categories', label: 'Category Expense Breakdown' },
                { id: 'goals', label: 'Optional Savings Goals' },
                { id: 'recent', label: 'Recent Activity Stream' },
              ].map((sec) => (
                <label
                  key={sec.id}
                  className="flex items-center justify-between p-2.5 rounded-lg bg-[#141414] border border-[#262626] cursor-pointer"
                >
                  <span className="text-xs font-medium text-white">{sec.label}</span>
                  <input
                    type="checkbox"
                    checked={prefs.visibleSections[sec.id]}
                    onChange={() => toggleSectionPref(sec.id)}
                    className="w-4 h-4 accent-[#10b981] rounded cursor-pointer"
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              onClick={() => setIsCustomizeOpen(false)}
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-[#9ca3af] bg-[#222222]"
            >
              Cancel
            </button>
            <button
              onClick={savePreferences}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#10b981] hover:bg-[#34d399] text-[#0b1f17] transition-colors"
            >
              Save Preferences
            </button>
          </div>
        </div>
      </Modal>

      {/* Edit Opening Baseline Modal */}
      <Modal
        isOpen={isOpeningBalanceModalOpen}
        onClose={() => setIsOpeningBalanceModalOpen(false)}
        title="Account Baseline Balance"
        subtitle="Configure the initial funds possessed before recording in ExpenseTrack"
      >
        <form onSubmit={handleSaveOpeningBalance} className="space-y-3.5">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#9ca3af] mb-1">
              Starting Baseline Amount ({currency})
            </label>
            <input
              type="number"
              step="any"
              min="0"
              value={openingBalanceInput}
              onChange={(e) => setOpeningBalanceInput(e.target.value)}
              placeholder="0.00"
              required
              className="w-full bg-[#141414] border border-[#2e2e2e] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#10b981]"
            />
            <p className="text-[11px] text-[#808080] mt-1.5 leading-relaxed">
              This records your starting liquid baseline for reference in settings. It is never treated as monthly income.
            </p>
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsOpeningBalanceModalOpen(false)}
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-[#9ca3af] bg-[#222222]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSavingOpeningBalance}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#10b981] hover:bg-[#34d399] text-[#0b1f17] transition-colors disabled:opacity-50"
            >
              {isSavingOpeningBalance ? 'Saving...' : 'Save Baseline'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default DashboardPage;
