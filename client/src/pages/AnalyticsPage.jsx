import React, { useState, useEffect } from 'react';
import {
  BarChart3,
  TrendingUp,
  TrendingDown,
  PiggyBank,
  Loader2,
  PieChart as PieIcon,
  CreditCard,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { formatCurrency } from '../utils/currency';
import { usePrivacy } from '../context/PrivacyContext';
import MonthSelector from '../components/common/MonthSelector';
import StatCard from '../components/common/StatCard';

const PIE_COLORS = [
  'var(--color-primary)', // emerald brand
  'var(--color-success)', // green
  'var(--color-savings)', // blue
  'var(--color-warning)', // amber
  '#8b5cf6', // purple
  '#06b6d4', // cyan
  '#ec4899', // pink
  '#14b8a6', // teal
  'var(--color-text-subtle)', // slate
];

const AnalyticsPage = () => {
  const { user } = useAuth();
  const currency = user?.currency || 'INR';
  const { formatMoney } = usePrivacy();

  const now = new Date();
  const [selectedDate, setSelectedDate] = useState({
    month: now.getMonth() + 1,
    year: now.getFullYear(),
  });

  const [loading, setLoading] = useState(true);
  const [analyticsData, setAnalyticsData] = useState(null);

  const fetchAnalytics = async () => {
    try {
      setLoading(true);
      const { data } = await api.get('/analytics/detailed', {
        params: {
          month: selectedDate.month,
          year: selectedDate.year,
        },
      });
      setAnalyticsData(data);
    } catch (err) {
      console.error('Failed to load analytics:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnalytics();
  }, [selectedDate]);

  if (loading && !analyticsData) {
    return (
      <div className="flex items-center justify-center min-h-[60vh] text-[var(--color-text-muted)]">
        <Loader2 className="w-6 h-6 text-[var(--color-primary)] animate-spin mr-3" />
        <span className="text-xs font-medium">Computing financial analytics...</span>
      </div>
    );
  }

  const comparison = analyticsData?.comparison || {
    current: { expense: 0, income: 0, savings: 0 },
    prior: { expense: 0, income: 0, savings: 0 },
    changes: { expensePercent: 0, incomePercent: 0, savingsPercent: 0 },
  };

  const monthlyTrends = analyticsData?.monthlyTrends || [];
  const categoryBreakdown = analyticsData?.categoryBreakdown || [];
  const paymentBreakdown = analyticsData?.paymentMethodBreakdown || [];
  const goals = analyticsData?.goals || [];
  const hasGoals = analyticsData?.hasGoals;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            Financial Analytics
          </h1>
          <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
            Multi-month trends, category distributions and growth ratios
          </p>
        </div>

        <MonthSelector
          month={selectedDate.month}
          year={selectedDate.year}
          onChange={setSelectedDate}
        />
      </div>

      {/* Month-over-Month Comparison Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          title="Monthly Outflow"
          value={formatMoney(comparison.current.expense, currency)}
          subtitle={`Prior month: ${formatMoney(comparison.prior.expense, currency)}`}
          trend={`${comparison.changes.expensePercent >= 0 ? '+' : ''}${comparison.changes.expensePercent}% vs last mo`}
          trendType={comparison.changes.expensePercent <= 0 ? 'positive' : 'negative'}
          icon={TrendingDown}
          variant="default"
        />

        <StatCard
          title="Monthly Inflow"
          value={formatMoney(comparison.current.income, currency)}
          subtitle={`Prior month: ${formatMoney(comparison.prior.income, currency)}`}
          trend={`${comparison.changes.incomePercent >= 0 ? '+' : ''}${comparison.changes.incomePercent}% vs last mo`}
          trendType={comparison.changes.incomePercent >= 0 ? 'positive' : 'negative'}
          icon={TrendingUp}
          variant="emerald"
        />

        <StatCard
          title="Monthly Savings Added"
          value={formatMoney(comparison.current.savings, currency)}
          subtitle={`Prior month: ${formatMoney(comparison.prior.savings, currency)}`}
          trend={`${comparison.changes.savingsPercent >= 0 ? '+' : ''}${comparison.changes.savingsPercent}% vs last mo`}
          trendType={comparison.changes.savingsPercent >= 0 ? 'positive' : 'negative'}
          icon={PiggyBank}
          variant="blue"
        />
      </div>

      {/* 12-Month Inflow vs Outflow Trend (Bar Chart) */}
      <div className="p-4 sm:p-5 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border-subtle)] shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-bold text-white tracking-tight">
              12-Month Cash Flow & Outlay
            </h3>
            <p className="text-xs text-[var(--color-text-muted)]">Comparing income, expenses and savings</p>
          </div>
          <div className="flex items-center gap-3.5 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--color-success)]" />
              <span className="text-[var(--color-text-muted)]">Income</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--color-expense)]" />
              <span className="text-[var(--color-text-muted)]">Expense</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--color-savings)]" />
              <span className="text-[var(--color-text-muted)]">Savings</span>
            </div>
          </div>
        </div>

        <div className="h-64 sm:h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthlyTrends} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <XAxis dataKey="label" stroke="var(--color-text-dim)" fontSize={10} tickLine={false} />
              <YAxis
                stroke="var(--color-text-dim)"
                fontSize={10}
                tickLine={false}
                tickFormatter={(val) => (val >= 1000 ? `${val / 1000}k` : val)}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (active && payload && payload.length) {
                    return (
                      <div className="bg-[var(--color-bg)] border border-[var(--color-border-muted)] p-2.5 rounded-lg shadow-lg text-xs space-y-1">
                        <p className="font-semibold text-white">{payload[0]?.payload?.label}</p>
                        <p className="text-[var(--color-success)]">
                          Income: {formatMoney(payload.find((p) => p.dataKey === 'income')?.value, currency)}
                        </p>
                        <p className="text-[var(--color-expense)]">
                          Expense: {formatMoney(payload.find((p) => p.dataKey === 'expense')?.value, currency)}
                        </p>
                        <p className="text-[var(--color-savings)]">
                          Savings: {formatMoney(payload.find((p) => p.dataKey === 'savings')?.value, currency)}
                        </p>
                      </div>
                    );
                  }
                  return null;
                }}
              />
              <Bar dataKey="income" fill="var(--color-success)" radius={[2, 2, 0, 0]} />
              <Bar dataKey="expense" fill="var(--color-expense)" radius={[2, 2, 0, 0]} />
              <Bar dataKey="savings" fill="var(--color-savings)" radius={[2, 2, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Category Breakdown & Payment Methods Split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Category Expense Distribution */}
        <div className="p-4 sm:p-5 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border-subtle)] shadow-sm flex flex-col">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-white tracking-tight">Category Distribution</h3>
            <p className="text-xs text-[var(--color-text-muted)]">Where your money went this month</p>
          </div>

          {categoryBreakdown.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-[var(--color-text-muted)] text-xs">
              <PieIcon className="w-8 h-8 text-[var(--color-text-dim)] mb-2" />
              No category data available for this month
            </div>
          ) : (
            <div className="flex-1 flex flex-col sm:flex-row items-center justify-between gap-5">
              <div className="w-44 h-44 sm:w-48 sm:h-48 relative shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryBreakdown}
                      dataKey="amount"
                      nameKey="category"
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={75}
                      paddingAngle={3}
                    >
                      {categoryBreakdown.map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={PIE_COLORS[index % PIE_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val) => formatCurrency(val, currency)}
                      contentStyle={{
                        backgroundColor: 'var(--color-bg)',
                        border: '1px solid var(--color-border-muted)',
                        borderRadius: '0.5rem',
                        fontSize: '12px',
                        color: 'var(--color-text)',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-1.5 w-full flex-1 max-h-52 overflow-y-auto pr-1">
                {categoryBreakdown.map((item, idx) => (
                  <div key={item.category} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                      />
                      <span className="text-[var(--color-text-muted)] truncate">{item.category}</span>
                    </div>
                    <span className="font-semibold text-white shrink-0">
                      {formatMoney(item.amount, currency)} ({item.percentage}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Payment Methods Breakdown */}
        <div className="p-4 sm:p-5 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border-subtle)] shadow-sm flex flex-col">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-white tracking-tight">Payment Instruments</h3>
            <p className="text-xs text-[var(--color-text-muted)]">Share of UPI, Cards and Cash</p>
          </div>

          {paymentBreakdown.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-[var(--color-text-muted)] text-xs">
              <CreditCard className="w-8 h-8 text-[var(--color-text-dim)] mb-2" />
              No payment transactions recorded for this month
            </div>
          ) : (
            <div className="space-y-2.5 flex-1 flex flex-col justify-center">
              {paymentBreakdown.map((pm) => (
                <div key={pm.paymentMethod} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[var(--color-text)]">{pm.paymentMethod}</span>
                    <span className="text-[var(--color-text-muted)] font-semibold">
                      {formatMoney(pm.amount, currency)} ({pm.percentage}%)
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[var(--color-border-subtle)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--color-primary)]"
                      style={{ width: `${Math.min(100, pm.percentage)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* SAVINGS GOAL CHARTS (ONLY IF USER HAS GOALS) */}
      {hasGoals && (
        <div className="p-4 sm:p-5 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border-subtle)] shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-white tracking-tight">Savings Goal Attainment</h3>
              <p className="text-xs text-[var(--color-text-muted)]">Progress against your targets</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {goals.map((g) => (
              <div key={g._id} className="p-3.5 rounded-lg bg-[var(--color-bg)] border border-[var(--color-border-subtle)] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white truncate max-w-[150px]">{g.name}</span>
                  <span className="text-xs font-semibold text-[var(--color-savings)]">{g.progress}%</span>
                </div>

                <div className="w-full h-1.5 rounded-full bg-[var(--color-border-subtle)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[var(--color-savings)]"
                    style={{ width: `${Math.min(100, g.progress)}%` }}
                  />
                </div>

                <div className="flex items-baseline justify-between text-[11px] text-[var(--color-text-muted)] pt-0.5">
                  <span>Current: {formatMoney(g.currentAmount, currency)}</span>
                  <span>Target: {formatMoney(g.targetAmount, currency)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default AnalyticsPage;
