// Currency configuration
export const CURRENCY_SYMBOLS = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
  CAD: 'CA$',
  AUD: 'AU$',
  AED: 'AED ',
  SGD: 'SG$',
};

/**
 * Format amount according to currency and Indian Numbering System for INR
 */
export const formatCurrency = (amount, currencyCode = 'INR', showDecimal = false) => {
  const num = Number(amount) || 0;
  const code = (currencyCode || 'INR').toUpperCase();
  const symbol = CURRENCY_SYMBOLS[code] || '₹';

  if (code === 'INR') {
    // Format with Indian numbering system: 1,00,000
    const formatter = new Intl.NumberFormat('en-IN', {
      maximumFractionDigits: showDecimal ? 2 : 0,
      minimumFractionDigits: showDecimal ? 2 : 0,
    });
    return `${symbol}${formatter.format(num)}`;
  }

  // Standard international format for other currencies
  const formatter = new Intl.NumberFormat('en-US', {
    maximumFractionDigits: showDecimal ? 2 : 0,
    minimumFractionDigits: showDecimal ? 2 : 0,
  });
  return `${symbol}${formatter.format(num)}`;
};

/**
 * Format date nicely: "27 Nov 2026" or "Nov 27"
 * Avoids UTC day-shift errors on date-only inputs (Phase 5.3)
 */
export const formatDate = (dateString, format = 'medium') => {
  if (!dateString) return '';
  if (typeof dateString === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateString) && format === 'input') {
    return dateString;
  }
  const date = new Date(dateString);
  if (isNaN(date.getTime())) return '';

  if (format === 'input') {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  if (format === 'short') {
    return date.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', month: 'short', day: 'numeric' });
  }

  return date.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
};

// Category Colors & Badges
export const CATEGORY_STYLES = {
  Food: { bg: 'bg-amber-500/10 text-amber-400 border-amber-500/20' },
  Groceries: { bg: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' },
  Transport: { bg: 'bg-blue-500/10 text-blue-400 border-blue-500/20' },
  Shopping: { bg: 'bg-purple-500/10 text-purple-400 border-purple-500/20' },
  Bills: { bg: 'bg-rose-500/10 text-rose-400 border-rose-500/20' },
  Education: { bg: 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20' },
  Entertainment: { bg: 'bg-pink-500/10 text-pink-400 border-pink-500/20' },
  Healthcare: { bg: 'bg-teal-500/10 text-teal-400 border-teal-500/20' },
  Subscriptions: { bg: 'bg-orange-500/10 text-orange-400 border-orange-500/20' },
  Salary: { bg: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' },
  Freelance: { bg: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20' },
  Business: { bg: 'bg-blue-500/10 text-blue-400 border-blue-500/20' },
  Gift: { bg: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20' },
  Refund: { bg: 'bg-violet-500/10 text-violet-400 border-violet-500/20' },
  Other: { bg: 'bg-slate-500/10 text-slate-400 border-slate-500/20' },
};
