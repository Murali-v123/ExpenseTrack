import React from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

export const SpendingTrendsChart = ({
  trends = [],
  privacyMode = false,
  formatMoney,
  currency = 'INR',
  isColSpan2 = false,
}) => {
  return (
    <div
      className={`${
        isColSpan2 ? 'lg:col-span-2' : 'lg:col-span-3'
      } p-4 sm:p-5 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border-subtle)] shadow-sm`}
    >
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-sm font-bold text-white tracking-tight">Spending & Income Trend</h3>
          <p className="text-xs text-[var(--color-text-muted)]">Past 6 months comparison</p>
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
        </div>
      </div>

      <div className="h-60 sm:h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={trends} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="incomeGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--color-success)" stopOpacity={0.25} />
                <stop offset="95%" stopColor="var(--color-success)" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="expenseGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--color-expense)" stopOpacity={0.2} />
                <stop offset="95%" stopColor="var(--color-expense)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <XAxis dataKey="monthName" stroke="var(--color-text-dim)" fontSize={11} tickLine={false} />
            <YAxis
              stroke="var(--color-text-dim)"
              fontSize={11}
              tickLine={false}
              tickFormatter={(val) => (privacyMode ? '•••' : val >= 1000 ? `${val / 1000}k` : val)}
            />
            <Tooltip
              content={({ active, payload }) => {
                if (active && payload && payload.length) {
                  return (
                    <div className="bg-[var(--color-bg)] border border-[var(--color-border-muted)] p-2.5 rounded-lg shadow-lg text-xs space-y-1">
                      <p className="font-semibold text-white">{payload[0]?.payload?.monthName}</p>
                      <p className="text-[var(--color-success)]">
                        Income: {formatMoney(payload[0]?.value, currency)}
                      </p>
                      <p className="text-[var(--color-expense)]">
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
              stroke="var(--color-success)"
              strokeWidth={1.5}
              fillOpacity={1}
              fill="url(#incomeGrad)"
            />
            <Area
              type="monotone"
              dataKey="expense"
              stroke="var(--color-expense)"
              strokeWidth={1.5}
              fillOpacity={1}
              fill="url(#expenseGrad)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

export default SpendingTrendsChart;
