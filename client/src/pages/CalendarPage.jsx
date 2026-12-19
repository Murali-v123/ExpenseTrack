import React, { useState, useEffect } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  TrendingDown,
  TrendingUp,
  Plus,
  ArrowUpRight,
  ArrowDownLeft,
  PiggyBank,
  Loader2,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { usePrivacy } from '../context/PrivacyContext';
import { formatDate } from '../utils/currency';
import QuickAddModal from '../components/QuickAddModal';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const CalendarPage = () => {
  const { user } = useAuth();
  const currency = user?.currency || 'INR';
  const { formatMoney } = usePrivacy();

  const now = new Date();
  const [currentMonth, setCurrentMonth] = useState(now.getMonth() + 1);
  const [currentYear, setCurrentYear] = useState(now.getFullYear());
  const [loading, setLoading] = useState(true);
  const [calendarData, setCalendarData] = useState(null);
  const [selectedDay, setSelectedDay] = useState(null);
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);

  const fetchCalendar = async () => {
    try {
      setLoading(true);
      const { data } = await api.get('/calendar', {
        params: {
          month: currentMonth,
          year: currentYear,
        },
      });
      setCalendarData(data);

      const todayStr = `${currentYear}-${String(currentMonth).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const foundToday = data.days?.find((d) => d.date === todayStr);
      if (foundToday) {
        setSelectedDay(foundToday);
      } else if (data.days && data.days.length > 0) {
        setSelectedDay(data.days[0]);
      }
    } catch (err) {
      console.error('Failed to fetch calendar:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCalendar();
  }, [currentMonth, currentYear]);

  const handlePrevMonth = () => {
    if (currentMonth === 1) {
      setCurrentMonth(12);
      setCurrentYear((y) => y - 1);
    } else {
      setCurrentMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonth === 12) {
      setCurrentMonth(1);
      setCurrentYear((y) => y + 1);
    } else {
      setCurrentMonth((m) => m + 1);
    }
  };

  const firstDayOfWeek = new Date(currentYear, currentMonth - 1, 1).getDay();
  const blankDays = Array.from({ length: firstDayOfWeek });

  const summary = calendarData?.summary || {
    totalMonthExpenses: 0,
    totalMonthIncome: 0,
    daysWithExpenses: 0,
    avgDailyExpense: 0,
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      {/* Top Header & Month Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <CalendarIcon className="w-6 h-6 text-[var(--color-primary)]" />
            <span>Financial Calendar</span>
          </h1>
          <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
            Day-by-day cash outlays, income receipts and spending intensity
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1 bg-[var(--color-surface)] border border-[var(--color-surface-hover)] rounded-lg p-1 shadow-sm">
            <button
              onClick={handlePrevMonth}
              className="p-1 rounded text-[var(--color-text-muted)] hover:text-white hover:bg-[var(--color-border-subtle)] transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2.5 text-xs font-semibold text-white min-w-[120px] text-center">
              {MONTH_NAMES[currentMonth - 1]} {currentYear}
            </span>
            <button
              onClick={handleNextMonth}
              className="p-1 rounded text-[var(--color-text-muted)] hover:text-white hover:bg-[var(--color-border-subtle)] transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            onClick={() => setIsQuickAddOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--color-primary-text)] font-semibold text-xs transition-colors active:scale-95 shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">Quick Add</span>
          </button>
        </div>
      </div>

      {/* Monthly Daily Spending Telemetry */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border-subtle)] shadow-sm">
          <span className="text-[11px] text-[var(--color-text-muted)] font-medium uppercase tracking-wider">Month Outflow</span>
          <p className="text-base sm:text-lg font-bold text-[var(--color-expense)] mt-1">
            {formatMoney(summary.totalMonthExpenses, currency)}
          </p>
          <span className="text-[10px] text-[var(--color-text-muted)]">{summary.daysWithExpenses} active spending days</span>
        </div>

        <div className="p-4 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border-subtle)] shadow-sm">
          <span className="text-[11px] text-[var(--color-text-muted)] font-medium uppercase tracking-wider">Month Inflow</span>
          <p className="text-base sm:text-lg font-bold text-[var(--color-success)] mt-1">
            {formatMoney(summary.totalMonthIncome, currency)}
          </p>
          <span className="text-[10px] text-[var(--color-text-muted)]">Recorded receipts</span>
        </div>

        <div className="p-4 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border-subtle)] shadow-sm">
          <span className="text-[11px] text-[var(--color-text-muted)] font-medium uppercase tracking-wider">Avg Daily Outlay</span>
          <p className="text-base sm:text-lg font-bold text-white mt-1">
            {formatMoney(summary.avgDailyExpense, currency)}
          </p>
          <span className="text-[10px] text-[var(--color-text-muted)]">Per active spending day</span>
        </div>

        <div className="p-4 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border-subtle)] shadow-sm">
          <span className="text-[11px] text-[var(--color-text-muted)] font-medium uppercase tracking-wider">Selected Date Outflow</span>
          <p className="text-base sm:text-lg font-bold text-white mt-1">
            {formatMoney(selectedDay?.totalExpenses || 0, currency)}
          </p>
          <span className="text-[10px] text-[var(--color-text-muted)]">{selectedDay?.date || 'Select a day'}</span>
        </div>
      </div>

      {/* Calendar Grid & Day Details Split */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Monthly Calendar Grid */}
        <div className="lg:col-span-2 p-4 sm:p-5 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border-subtle)] shadow-sm">
          {/* Weekday Labels */}
          <div className="grid grid-cols-7 gap-1 sm:gap-2 text-center text-[11px] font-semibold text-[var(--color-text-muted)] pb-2.5 border-b border-[var(--color-border-subtle)] mb-2.5">
            {WEEKDAYS.map((day) => (
              <span key={day} className="truncate">
                {day}
              </span>
            ))}
          </div>

          {loading ? (
            <div className="h-64 flex items-center justify-center text-[var(--color-text-muted)]">
              <Loader2 className="w-6 h-6 text-[var(--color-primary)] animate-spin" />
            </div>
          ) : (
            <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
              {blankDays.map((_, idx) => (
                <div key={`blank-${idx}`} className="h-14 sm:h-18 rounded-lg bg-[var(--color-bg)]/40" />
              ))}

              {calendarData?.days?.map((day) => {
                const isSelected = selectedDay?.date === day.date;
                const hasExpense = day.totalExpenses > 0;
                const hasIncome = day.totalIncome > 0;

                return (
                  <button
                    key={day.date}
                    onClick={() => setSelectedDay(day)}
                    className={`h-14 sm:h-18 rounded-lg p-1.5 text-left flex flex-col justify-between transition-colors relative cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--color-surface-card)] border-2 border-[var(--color-primary)]'
                        : hasExpense
                        ? 'bg-[var(--color-bg)] border border-[var(--color-border-muted)] hover:border-[var(--color-border)]'
                        : 'bg-[var(--color-bg)] border border-[var(--color-surface-2)] hover:border-[var(--color-border-card)]'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span
                        className={`text-xs font-bold ${
                          isSelected ? 'text-[var(--color-primary)]' : 'text-[var(--color-text)]'
                        }`}
                      >
                        {day.day}
                      </span>
                      {day.transactionsCount > 0 && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-primary)]" />
                      )}
                    </div>

                    <div className="min-w-0 w-full overflow-hidden">
                      {hasExpense && (
                        <p className="text-[10px] sm:text-[11px] font-bold text-[var(--color-expense)] truncate">
                          -{formatMoney(day.totalExpenses, currency)}
                        </p>
                      )}
                      {hasIncome && !hasExpense && (
                        <p className="text-[10px] sm:text-[11px] font-bold text-[var(--color-success)] truncate">
                          +{formatMoney(day.totalIncome, currency)}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Selected Date Details Sidebar */}
        <div className="p-4 sm:p-5 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border-subtle)] shadow-sm flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-[var(--color-border-subtle)]">
              <div>
                <h3 className="text-sm font-bold text-white tracking-tight">
                  {selectedDay ? formatDate(selectedDay.date) : 'Day Details'}
                </h3>
                <p className="text-xs text-[var(--color-text-muted)]">
                  {selectedDay?.items?.length || 0} transaction(s) recorded
                </p>
              </div>

              <button
                onClick={() => setIsQuickAddOpen(true)}
                className="p-1 rounded bg-[var(--color-bg)] text-[var(--color-primary)] hover:text-white hover:bg-[var(--color-surface-2)] border border-[var(--color-border-muted)] transition-colors cursor-pointer"
                title="Add for this day"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            {/* Daily Net Summary */}
            <div className="grid grid-cols-2 gap-2 my-3.5">
              <div className="p-2.5 rounded-lg bg-[var(--color-bg)] border border-[var(--color-border-subtle)]">
                <span className="text-[10px] font-semibold text-[var(--color-text-muted)] uppercase">Expense</span>
                <p className="text-xs sm:text-sm font-bold text-[var(--color-expense)] mt-0.5">
                  {formatMoney(selectedDay?.totalExpenses || 0, currency)}
                </p>
              </div>
              <div className="p-2.5 rounded-lg bg-[var(--color-bg)] border border-[var(--color-border-subtle)]">
                <span className="text-[10px] font-semibold text-[var(--color-text-muted)] uppercase">Income</span>
                <p className="text-xs sm:text-sm font-bold text-[var(--color-success)] mt-0.5">
                  {formatMoney(selectedDay?.totalIncome || 0, currency)}
                </p>
              </div>
            </div>

            {/* List of day transactions */}
            {!selectedDay || selectedDay.items.length === 0 ? (
              <div className="text-center py-8 text-[var(--color-text-muted)] text-xs">
                No financial transactions recorded on this date.
              </div>
            ) : (
              <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                {selectedDay.items.map((item) => {
                  const isExp = item.type === 'expense';
                  const isInc = item.type === 'income';

                  return (
                    <div
                      key={item._id}
                      className="p-2.5 rounded-lg bg-[var(--color-bg)] border border-[var(--color-border-subtle)] flex items-center justify-between"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <div
                          className={`w-6 h-6 rounded flex items-center justify-center shrink-0 ${
                            isInc
                              ? 'bg-[var(--color-success-bg)] text-[var(--color-success)]'
                              : isExp
                              ? 'bg-[var(--color-danger-bg)] text-[var(--color-expense)]'
                              : 'bg-[var(--color-savings-bg)] text-[var(--color-savings)]'
                          }`}
                        >
                          {isInc ? (
                            <ArrowDownLeft className="w-3 h-3" />
                          ) : isExp ? (
                            <ArrowUpRight className="w-3 h-3" />
                          ) : (
                            <PiggyBank className="w-3 h-3" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-white truncate">{item.title}</p>
                          <p className="text-[10px] text-[var(--color-text-muted)] truncate">{item.category}</p>
                        </div>
                      </div>

                      <span
                        className={`text-xs font-bold shrink-0 ${
                          isInc ? 'text-[var(--color-success)]' : isExp ? 'text-[var(--color-expense)]' : 'text-[var(--color-savings)]'
                        }`}
                      >
                        {isInc ? '+' : isExp ? '-' : ''} {formatMoney(item.amount, currency)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <QuickAddModal
        isOpen={isQuickAddOpen}
        onClose={() => setIsQuickAddOpen(false)}
        onSuccess={fetchCalendar}
      />
    </div>
  );
};

export default CalendarPage;
