import React from 'react';
import { AlertTriangle, AlertCircle, Info } from 'lucide-react';

const AlertBanner = ({ type = 'warning', title, message, action, onAction, onDismiss }) => {
  const styles = {
    warning: {
      bg: 'bg-[#1e1b14] border-[#383020] text-[var(--color-warning)]',
      icon: AlertTriangle,
      iconColor: 'text-[var(--color-warning)]',
    },
    danger: {
      bg: 'bg-[#201515] border-[#3d2020] text-[var(--color-expense)]',
      icon: AlertCircle,
      iconColor: 'text-[var(--color-expense)]',
    },
    info: {
      bg: 'bg-[#141822] border-[#20293d] text-[#38bdf8]',
      icon: Info,
      iconColor: 'text-[#38bdf8]',
    },
    emerald: {
      bg: 'bg-[#131d17] border-[#203828] text-[#22c55e]',
      icon: Info,
      iconColor: 'text-[#22c55e]',
    },
  };

  const current = styles[type] || styles.warning;
  const Icon = current.icon;

  return (
    <div className={`p-3.5 sm:p-4 rounded-xl border flex items-start gap-3 ${current.bg}`}>
      <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${current.iconColor}`} />
      <div className="flex-1 min-w-0">
        {title && <h5 className="text-xs sm:text-sm font-semibold text-white tracking-tight">{title}</h5>}
        {message && <p className="text-xs text-[#d1d5db] mt-0.5 leading-relaxed">{message}</p>}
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
