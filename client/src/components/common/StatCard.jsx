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
    default: 'bg-[#1a1a1a] border-[#262626]',
    emerald: 'bg-[#141b16] border-[#203325]',
    amber: 'bg-[#1b1712] border-[#382b1d]',
    blue: 'bg-[#121824] border-[#1d2b42]',
    accent: 'bg-[#1a1313] border-[#381a1a]',
  };

  const iconStyles = {
    default: 'bg-[#222222] text-[#9ca3af]',
    emerald: 'bg-[#1e2e21] text-[#22c55e] border border-[#22c55e]/20',
    amber: 'bg-[#2e2417] text-[#f59e0b] border border-[#f59e0b]/20',
    blue: 'bg-[#1a2538] text-[#3b82f6] border border-[#3b82f6]/20',
    accent: 'bg-[#10b981]/10 text-[#10b981] border border-[#10b981]/30',
  };

  return (
    <div
      className={`rounded-xl p-4 sm:p-5 border transition-colors shadow-sm ${
        variantStyles[variant] || variantStyles.default
      } ${className}`}
    >
      <div className="flex items-start justify-between">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-medium text-[#9ca3af] uppercase tracking-wider">{title}</p>
          <h3 className="text-xl sm:text-2xl font-bold text-white mt-1 tracking-tight truncate">{value}</h3>
        </div>
        {Icon && (
          <div className={`p-2 rounded-lg shrink-0 ml-3 ${iconStyles[variant] || iconStyles.default}`}>
            <Icon className="w-4 h-4" />
          </div>
        )}
      </div>

      {(subtitle || trend) && (
        <div className="mt-3 pt-2.5 border-t border-[#262626] flex items-center justify-between text-[11px]">
          {subtitle && <span className="text-[#808080] truncate mr-2">{subtitle}</span>}
          {trend && (
            <span
              className={`font-semibold shrink-0 ${
                trendType === 'positive'
                  ? 'text-[#22c55e]'
                  : trendType === 'negative'
                  ? 'text-[#ef4444]'
                  : 'text-[#9ca3af]'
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
