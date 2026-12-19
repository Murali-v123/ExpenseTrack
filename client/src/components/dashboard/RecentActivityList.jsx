import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownLeft, ArrowUpRight, PiggyBank } from 'lucide-react';
import { formatDate } from '../../utils/currency';

export const RecentActivityList = ({ recent = [], currency = 'INR', formatMoney }) => {
  return (
    <div className="p-4 sm:p-5 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border-subtle)] shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-sm font-bold text-white tracking-tight">Recent Activity</h3>
          <p className="text-xs text-[var(--color-text-muted)]">Latest income, expenses, and savings records</p>
        </div>
        <Link
          to="/search"
          className="text-xs font-medium px-2.5 py-1 rounded-lg bg-[var(--color-bg)] hover:bg-[var(--color-surface-2)] border border-[var(--color-surface-hover)] text-[var(--color-text-muted)] transition-colors"
        >
          Search All
        </Link>
      </div>

      {recent.length === 0 ? (
        <div className="p-6 text-center text-[var(--color-text-muted)] text-xs">
          No transactions recorded yet. Record your income, expenses, or savings above.
        </div>
      ) : (
        <div className="divide-y divide-[var(--color-border-subtle)]">
          {recent.map((item) => {
            const isIncome = item.type === 'income';
            const isExpense = item.type === 'expense';
            const isSavingsDeposit = item.type === 'savings' && item.savingsType === 'deposit';

            return (
              <div
                key={`${item.type}-${item._id}`}
                className="py-3 flex items-center justify-between hover:bg-[var(--color-bg)] px-2 rounded-lg transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      isIncome
                        ? 'bg-[var(--color-success-bg)] text-[var(--color-success)] border border-[var(--color-success)]/20'
                        : isExpense
                        ? 'bg-[var(--color-danger-bg)] text-[var(--color-expense)] border border-[var(--color-expense)]/20'
                        : isSavingsDeposit
                        ? 'bg-[var(--color-savings-bg)] text-[var(--color-savings)] border border-[var(--color-savings)]/20'
                        : 'bg-[var(--color-warning-bg)] text-[var(--color-warning)] border border-[var(--color-warning)]/20'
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
                    <p className="text-[11px] text-[var(--color-text-muted)]">
                      {item.category} • {formatDate(item.date)}
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <span
                    className={`text-xs sm:text-sm font-bold ${
                      isIncome
                        ? 'text-[var(--color-success)]'
                        : isExpense
                        ? 'text-[var(--color-expense)]'
                        : isSavingsDeposit
                        ? 'text-[var(--color-savings)]'
                        : 'text-[var(--color-warning)]'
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
  );
};

export default RecentActivityList;
