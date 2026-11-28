import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownLeft, ArrowUpRight, PiggyBank } from 'lucide-react';
import { formatDate } from '../../utils/currency';

export const RecentActivityList = ({ recent = [], currency = 'INR', formatMoney }) => {
  return (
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
  );
};

export default RecentActivityList;
