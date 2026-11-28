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
      className={`flex flex-col items-center justify-center p-8 sm:p-12 text-center rounded-xl border border-dashed border-[#2e2e2e] bg-[#141414] ${className}`}
    >
      {Icon && (
        <div className="w-12 h-12 rounded-xl bg-[#1c1c1c] border border-[#2a2a2a] flex items-center justify-center text-[#9ca3af] mb-3">
          <Icon className="w-6 h-6 text-[#10b981]" />
        </div>
      )}
      <h4 className="text-sm sm:text-base font-semibold text-white tracking-tight">{title}</h4>
      {description && (
        <p className="text-xs text-[#9ca3af] max-w-sm mt-1 leading-relaxed">
          {description}
        </p>
      )}
      {actionText && onAction && (
        <button
          onClick={onAction}
          className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#10b981] hover:bg-[#34d399] text-[#0b1f17] transition-colors active:scale-95 shadow-sm cursor-pointer"
        >
          {actionText}
        </button>
      )}
    </div>
  );
};

export default EmptyState;
