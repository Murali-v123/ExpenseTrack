import React from 'react';
import { Edit2, Trash2, Loader2 } from 'lucide-react';
import { formatDate } from '../../utils/currency';

export const ExpenseTable = ({
  expenses = [],
  currency = 'INR',
  formatMoney,
  onEdit,
  onDelete,
  isDeleting,
}) => {
  return (
    <>
      {/* Desktop Table View */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[var(--color-bg)] text-[var(--color-text-muted)] font-semibold border-b border-[var(--color-border-subtle)]">
            <tr>
              <th className="py-3 px-5">Title & Notes</th>
              <th className="py-3 px-4">Category</th>
              <th className="py-3 px-4">Payment Method</th>
              <th className="py-3 px-4">Date</th>
              <th className="py-3 px-5 text-right">Amount</th>
              <th className="py-3 px-5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-border-subtle)]">
            {expenses.map((exp) => (
              <tr key={exp._id} className="hover:bg-[var(--color-bg)] transition-colors">
                <td className="py-3 px-5">
                  <div className="font-semibold text-white text-xs sm:text-sm">{exp.title}</div>
                  {exp.notes && (
                    <div className="text-[var(--color-text-muted)] text-[11px] truncate max-w-xs mt-0.5">
                      {exp.notes}
                    </div>
                  )}
                </td>
                <td className="py-3 px-4">
                  <span className="inline-block px-2 py-0.5 rounded text-[10px] font-medium bg-[var(--color-bg)] text-[var(--color-text-muted)] border border-[var(--color-border-muted)]">
                    {exp.category}
                  </span>
                </td>
                <td className="py-3 px-4 text-[var(--color-text-muted)]">{exp.paymentMethod}</td>
                <td className="py-3 px-4 text-[var(--color-text-muted)]">{formatDate(exp.date)}</td>
                <td className="py-3 px-5 text-right font-bold text-[var(--color-expense)] text-xs sm:text-sm">
                  -{formatMoney(exp.amount, currency)}
                </td>
                <td className="py-3 px-5 text-right">
                  <div className="flex items-center justify-end gap-1">
                    <button
                      onClick={() => onEdit(exp)}
                      className="p-1 rounded text-[var(--color-text-muted)] hover:text-white hover:bg-[var(--color-surface-2)] transition-colors"
                      title="Edit"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => onDelete(exp._id)}
                      disabled={isDeleting === exp._id}
                      className="p-1 rounded text-[var(--color-text-muted)] hover:text-[var(--color-expense)] hover:bg-[var(--color-expense)]/10 transition-colors"
                      title="Delete"
                    >
                      {isDeleting === exp._id ? (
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
        {expenses.map((exp) => (
          <div key={exp._id} className="p-3 space-y-1.5">
            <div className="flex items-start justify-between">
              <div>
                <h4 className="text-xs sm:text-sm font-semibold text-white">{exp.title}</h4>
                <p className="text-[11px] text-[var(--color-text-muted)]">
                  {formatDate(exp.date)} • {exp.paymentMethod}
                </p>
              </div>
              <span className="text-xs sm:text-sm font-bold text-[var(--color-expense)]">
                -{formatMoney(exp.amount, currency)}
              </span>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-medium bg-[var(--color-bg)] text-[var(--color-text-muted)] border border-[var(--color-border-muted)]">
                {exp.category}
              </span>

              <div className="flex items-center gap-1">
                <button
                  onClick={() => onEdit(exp)}
                  className="p-1 rounded text-[var(--color-text-muted)] hover:text-white bg-[var(--color-bg)]"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => onDelete(exp._id)}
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
  );
};

export default ExpenseTable;
