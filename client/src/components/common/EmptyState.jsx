import React from 'react';

const EmptyState = ({
  icon: Icon,
  title,
  description,
  actionText,
  onAction,
  className = '',
}) => {
  return (
    <div
      className={`flex flex-col items-center justify-center p-8 sm:p-12 text-center rounded-xl border border-dashed border-[var(--color-border-muted)] bg-[var(--color-bg)] ${className}`}
    >
      {Icon && (
        <div className="w-12 h-12 rounded-xl bg-[var(--color-surface-card)] border border-[var(--color-surface-hover)] flex items-center justify-center text-[var(--color-text-muted)] mb-3">
          <Icon className="w-6 h-6 text-[var(--color-primary)]" />
        </div>
      )}
      <h4 className="text-sm sm:text-base font-semibold text-white tracking-tight">{title}</h4>
      {description && (
        <p className="text-xs text-[var(--color-text-muted)] max-w-sm mt-1 leading-relaxed">
          {description}
        </p>
      )}
      {actionText && onAction && (
        <button
          onClick={onAction}
          className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--color-primary-text)] transition-colors active:scale-95 shadow-sm cursor-pointer"
        >
          {actionText}
        </button>
      )}
    </div>
  );
};

export default EmptyState;
