import React from 'react';
import { Bell } from 'lucide-react';

/**
 * Extracted Routine Reminders Settings Card (Phase 6.2)
 */
export default function SettingsRemindersCard({ reminders, onToggle, onTimeChange }) {
  const toggleItems = [
    {
      key: 'dailyExpense',
      title: 'Daily Expense Logging Reminder',
      description: 'Prompt every evening to log out-of-pocket spending',
    },
    {
      key: 'weeklyReview',
      title: 'Weekly Financial Review',
      description: 'Sunday alert to inspect week-to-date spending',
    },
    {
      key: 'recurringPayments',
      title: 'Upcoming Recurring Payment Alert',
      description: 'Check for scheduled bills or subscriptions due in next 3 days',
    },
  ];

  return (
    <div className="p-5 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border-subtle)] shadow-sm">
      <div className="flex items-center gap-3 pb-4 border-b border-[var(--color-border-subtle)] mb-4">
        <div className="w-8 h-8 rounded-lg bg-[var(--color-bg)] border border-[var(--color-border-muted)] flex items-center justify-center text-[var(--color-warning)]">
          <Bell className="w-4 h-4" />
        </div>
        <div>
          <h3 className="text-sm font-bold text-white tracking-tight">Routine Reminders</h3>
          <p className="text-xs text-[var(--color-text-muted)]">
            Client-side browser notifications for routine financial habits
          </p>
        </div>
      </div>

      <div className="space-y-3">
        {toggleItems.map((item) => (
          <div
            key={item.key}
            className="flex items-center justify-between p-3 rounded-lg bg-[var(--color-bg)] border border-[var(--color-border-subtle)]"
          >
            <div>
              <p className="text-xs sm:text-sm font-semibold text-white">{item.title}</p>
              <p className="text-[11px] text-[var(--color-text-muted)]">{item.description}</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(reminders[item.key])}
              aria-label={item.title}
              onClick={() => onToggle(item.key)}
              className={`w-10 h-5 flex items-center rounded-full p-0.5 transition-colors cursor-pointer ${
                reminders[item.key] ? 'bg-[var(--color-primary)]' : 'bg-[var(--color-surface-hover)]'
              }`}
            >
              <div
                className={`bg-white w-4 h-4 rounded-full shadow transform transition-transform ${
                  reminders[item.key] ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        ))}

        <div className="flex items-center justify-between p-3 rounded-lg bg-[var(--color-bg)] border border-[var(--color-border-subtle)]">
          <div>
            <label htmlFor="preferred-reminder-time" className="text-xs sm:text-sm font-semibold text-white">
              Preferred Reminder Time
            </label>
            <p className="text-[11px] text-[var(--color-text-muted)]">Target time for daily prompts</p>
          </div>
          <input
            id="preferred-reminder-time"
            type="time"
            value={reminders.reminderTime || '20:00'}
            onChange={(e) => onTimeChange(e.target.value)}
            className="bg-[var(--color-surface)] border border-[var(--color-border-muted)] rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none focus:border-[var(--color-primary)] cursor-pointer"
          />
        </div>
      </div>
    </div>
  );
}
