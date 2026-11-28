import React from 'react';
import { CheckCircle2, Edit2, Trash2, Plus } from 'lucide-react';

export const SavingsGoalCard = ({
  goal,
  GoalIcon,
  currency = 'INR',
  formatMoney,
  onToggleStatus,
  onEdit,
  onDelete,
  onAddMoney,
  onWithdraw,
}) => {
  const isCompleted = goal.status === 'completed';

  return (
    <div
      className={`p-4 rounded-xl border transition-colors flex flex-col justify-between ${
        isCompleted
          ? 'bg-[#141d18] border-[#22c55e]/30'
          : 'bg-[#1a1a1a] border-[#262626] hover:border-[#383838]'
      }`}
    >
      <div>
        {/* Goal Header */}
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border ${
                isCompleted
                  ? 'bg-[#192b1f] border-[#22c55e]/30 text-[#22c55e]'
                  : 'bg-[#141414] border-[#2e2e2e] text-[#9ca3af]'
              }`}
            >
              {GoalIcon && <GoalIcon className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <h4 className="text-xs sm:text-sm font-bold text-white truncate">{goal.name}</h4>
              <span className="text-[10px] text-[#808080] font-medium">{goal.category}</span>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={() => onToggleStatus(goal._id)}
              className={`p-1 rounded transition-colors ${
                isCompleted
                  ? 'text-[#22c55e] hover:bg-[#22c55e]/10'
                  : 'text-[#808080] hover:text-white hover:bg-[#262626]'
              }`}
              title={isCompleted ? 'Mark Active' : 'Mark Completed'}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onEdit(goal)}
              className="p-1 rounded text-[#808080] hover:text-white hover:bg-[#262626] transition-colors"
              title="Edit Goal"
            >
              <Edit2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onDelete(goal)}
              className="p-1 rounded text-[#808080] hover:text-[#ef4444] hover:bg-[#ef4444]/10 transition-colors"
              title="Delete Goal"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {goal.description && (
          <p className="text-xs text-[#9ca3af] line-clamp-2 mb-3">{goal.description}</p>
        )}

        <div className="space-y-1 mb-3">
          <div className="flex items-baseline justify-between">
            <span className="text-lg font-bold text-white">
              {formatMoney(goal.currentAmount, currency)}
            </span>
            <span className="text-[11px] text-[#808080]">
              Target: {formatMoney(goal.targetAmount, currency)}
            </span>
          </div>
          <div className="flex justify-between text-[11px] text-[#808080]">
            <span>{goal.progressPercentage}% saved</span>
            <span>
              {goal.remainingAmount > 0
                ? `${formatMoney(goal.remainingAmount, currency)} remaining`
                : 'Achieved!'}
            </span>
          </div>
        </div>

        <div className="w-full h-1.5 rounded-full bg-[#262626] overflow-hidden mb-3">
          <div
            className={`h-full rounded-full ${
              isCompleted ? 'bg-[#22c55e]' : 'bg-[#3b82f6]'
            }`}
            style={{ width: `${Math.min(100, goal.progressPercentage)}%` }}
          />
        </div>
      </div>

      <div className="pt-2 border-t border-[#262626] flex gap-2">
        <button
          onClick={() => onAddMoney(goal._id)}
          className="flex-1 py-1 px-2 rounded-md text-xs font-semibold bg-[#141414] hover:bg-[#222222] border border-[#2e2e2e] text-[#f5f5f5] transition-colors flex items-center justify-center gap-1 cursor-pointer"
        >
          <Plus className="w-3 h-3 text-[#10b981]" />
          <span>Add Money</span>
        </button>
        <button
          onClick={() => onWithdraw(goal._id)}
          disabled={goal.currentAmount <= 0}
          className="py-1 px-2.5 rounded-md text-xs font-semibold text-[#9ca3af] hover:text-white bg-[#141414] hover:bg-[#222222] border border-[#2e2e2e] transition-colors disabled:opacity-40"
        >
          Withdraw
        </button>
      </div>
    </div>
  );
};

export default SavingsGoalCard;
