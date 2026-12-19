import React from 'react';

const StatCard = ({
  title,
  value,
  subtitle,
  icon: Icon,
  trend,
  trendType = 'neutral', // 'positive' | 'negative' | 'neutral'
  variant = 'default', // 'default' | 'emerald' | 'amber' | 'blue' | 'accent'
  className = '',
}) => {
  const variantStyles = {
    default: 'bg-[var(--color-surface)] border-[var(--color-border-subtle)]',
    emerald: 'bg-[var(--color-success-surface)] border-[var(--color-success-bg)]',
    amber: 'bg-[var(--color-warning-bg)] border-[var(--color-warning-bg)]',
    blue: 'bg-[var(--color-savings-bg)] border-[var(--color-savings-bg)]',
    accent: 'bg-[var(--color-danger-surface)] border-[var(--color-danger-border)]',
  };

  const iconStyles = {
    default: 'bg-[var(--color-surface-2)] text-[var(--color-text-muted)]',
    emerald: 'bg-[var(--color-success-bg)] text-[var(--color-success)] border border-[var(--color-success)]/20',
    amber: 'bg-[var(--color-warning-bg)] text-[var(--color-warning)] border border-[var(--color-warning)]/20',
    blue: 'bg-[var(--color-savings-bg)] text-[var(--color-savings)] border border-[var(--color-savings)]/20',
    accent: 'bg-[var(--color-primary)]/10 text-[var(--color-primary)] border border-[var(--color-primary)]/30',
  };

  return (
    <div
      className={`rounded-xl p-4 sm:p-5 border transition-colors shadow-sm ${
        variantStyles[variant] || variantStyles.default
      } ${className}`}
    >
      <div className="flex items-start justify-between">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-medium text-[var(--color-text-muted)] uppercase tracking-wider">{title}</p>
          <h3 className="text-xl sm:text-2xl font-bold text-white mt-1 tracking-tight truncate">{value}</h3>
        </div>
        {Icon && (
          <div className={`p-2 rounded-lg shrink-0 ml-3 ${iconStyles[variant] || iconStyles.default}`}>
            <Icon className="w-4 h-4" />
          </div>
        )}
      </div>

      {(subtitle || trend) && (
        <div className="mt-3 pt-2.5 border-t border-[var(--color-border-subtle)] flex items-center justify-between text-[11px]">
          {subtitle && <span className="text-[var(--color-text-muted)] truncate mr-2">{subtitle}</span>}
          {trend && (
            <span
              className={`font-semibold shrink-0 ${
                trendType === 'positive'
                  ? 'text-[var(--color-success)]'
                  : trendType === 'negative'
                  ? 'text-[var(--color-expense)]'
                  : 'text-[var(--color-text-muted)]'
              }`}
            >
              {trend}
            </span>
          )}
        </div>
      )}
    </div>
  );
};

export default StatCard;
