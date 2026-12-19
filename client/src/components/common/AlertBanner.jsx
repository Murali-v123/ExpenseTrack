import React from 'react';
import { AlertTriangle, AlertCircle, Info } from 'lucide-react';

const AlertBanner = ({ type = 'warning', title, message, action, onAction, onDismiss }) => {
  const styles = {
    warning: {
      bg: 'bg-[var(--color-warning-bg)] border-[var(--color-warning-bg)] text-[var(--color-warning)]',
      icon: AlertTriangle,
      iconColor: 'text-[var(--color-warning)]',
    },
    danger: {
      bg: 'bg-[var(--color-danger-bg)] border-[var(--color-danger-border)] text-[var(--color-expense)]',
      icon: AlertCircle,
      iconColor: 'text-[var(--color-expense)]',
    },
    info: {
      bg: 'bg-[var(--color-savings-bg)] border-[var(--color-savings-bg)] text-[var(--color-savings-muted)]',
      icon: Info,
      iconColor: 'text-[var(--color-savings-muted)]',
    },
    emerald: {
      bg: 'bg-[var(--color-success-bg)] border-[var(--color-success-bg)] text-[var(--color-success)]',
      icon: Info,
      iconColor: 'text-[var(--color-success)]',
    },
  };

  const current = styles[type] || styles.warning;
  const Icon = current.icon;

  return (
    <div className={`p-3.5 sm:p-4 rounded-xl border flex items-start gap-3 ${current.bg}`}>
      <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${current.iconColor}`} />
      <div className="flex-1 min-w-0">
        {title && <h5 className="text-xs sm:text-sm font-semibold text-white tracking-tight">{title}</h5>}
        {message && <p className="text-xs text-[var(--color-text-muted)] mt-0.5 leading-relaxed">{message}</p>}
      </div>
      {action && onAction && (
        <button
          onClick={onAction}
          className="shrink-0 text-xs font-semibold px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-white transition-colors"
        >
          {action}
        </button>
      )}
      {onDismiss && (
        <button
          onClick={onDismiss}
          className="shrink-0 text-xs text-[var(--color-text-muted)] hover:text-white transition-colors ml-1"
        >
          Dismiss
        </button>
      )}
    </div>
  );
};

export default AlertBanner;
