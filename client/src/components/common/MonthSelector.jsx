import React from 'react';
import { ChevronLeft, ChevronRight, Calendar } from 'lucide-react';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const MonthSelector = ({ month, year, onChange }) => {
  const handlePrev = () => {
    if (month === 1) {
      onChange({ month: 12, year: year - 1 });
    } else {
      onChange({ month: month - 1, year });
    }
  };

  const handleNext = () => {
    if (month === 12) {
      onChange({ month: 1, year: year + 1 });
    } else {
      onChange({ month: month + 1, year });
    }
  };

  const handleMonthChange = (e) => {
    onChange({ month: parseInt(e.target.value, 10), year });
  };

  const handleYearChange = (e) => {
    onChange({ month, year: parseInt(e.target.value, 10) });
  };

  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 7 }, (_, i) => currentYear - 3 + i);

  return (
    <div className="flex items-center gap-1 bg-[var(--color-surface)] border border-[var(--color-surface-hover)] rounded-lg p-1 shadow-sm">
      <button
        onClick={handlePrev}
        className="p-1 rounded text-[var(--color-text-muted)] hover:text-white hover:bg-[var(--color-border-subtle)] transition-colors"
        title="Previous Month"
        aria-label="Previous Month"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>

      <div className="flex items-center gap-1.5 px-2">
        <Calendar className="w-3.5 h-3.5 text-[var(--color-primary)] hidden sm:block" />
        <select
          value={month}
          onChange={handleMonthChange}
          className="bg-transparent text-xs font-semibold text-[var(--color-text)] focus:outline-none cursor-pointer py-1"
        >
          {MONTH_NAMES.map((name, idx) => (
            <option key={name} value={idx + 1} className="bg-[var(--color-surface)] text-[var(--color-text)]">
              {name}
            </option>
          ))}
        </select>

        <select
          value={year}
          onChange={handleYearChange}
          className="bg-transparent text-xs font-semibold text-[var(--color-text-muted)] focus:outline-none cursor-pointer py-1"
        >
          {years.map((y) => (
            <option key={y} value={y} className="bg-[var(--color-surface)] text-[var(--color-text)]">
              {y}
            </option>
          ))}
        </select>
      </div>

      <button
        onClick={handleNext}
        className="p-1 rounded text-[var(--color-text-muted)] hover:text-white hover:bg-[var(--color-border-subtle)] transition-colors"
        title="Next Month"
        aria-label="Next Month"
      >
        <ChevronRight className="w-4 h-4" />
      </button>
    </div>
  );
};

export default MonthSelector;
