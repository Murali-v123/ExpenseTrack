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
    <div className="flex items-center gap-1 bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg p-1 shadow-sm">
      <button
        onClick={handlePrev}
        className="p-1 rounded text-[#9ca3af] hover:text-white hover:bg-[#262626] transition-colors"
        title="Previous Month"
        aria-label="Previous Month"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>

      <div className="flex items-center gap-1.5 px-2">
        <Calendar className="w-3.5 h-3.5 text-[#10b981] hidden sm:block" />
        <select
          value={month}
          onChange={handleMonthChange}
          className="bg-transparent text-xs font-semibold text-[#f5f5f5] focus:outline-none cursor-pointer py-1"
        >
          {MONTH_NAMES.map((name, idx) => (
            <option key={name} value={idx + 1} className="bg-[#1a1a1a] text-[#f5f5f5]">
              {name}
            </option>
          ))}
        </select>

        <select
          value={year}
          onChange={handleYearChange}
          className="bg-transparent text-xs font-semibold text-[#9ca3af] focus:outline-none cursor-pointer py-1"
        >
          {years.map((y) => (
            <option key={y} value={y} className="bg-[#1a1a1a] text-[#f5f5f5]">
              {y}
            </option>
          ))}
        </select>
      </div>

      <button
        onClick={handleNext}
        className="p-1 rounded text-[#9ca3af] hover:text-white hover:bg-[#262626] transition-colors"
        title="Next Month"
        aria-label="Next Month"
      >
        <ChevronRight className="w-4 h-4" />
      </button>
    </div>
  );
};

export default MonthSelector;
