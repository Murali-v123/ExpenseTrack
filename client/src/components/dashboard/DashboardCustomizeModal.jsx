import React from 'react';
import Modal from '../common/Modal';

export const DashboardCustomizeModal = ({
  isOpen,
  onClose,
  prefs,
  toggleCardPref,
  toggleSectionPref,
  savePreferences,
}) => {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Customize Dashboard"
      subtitle="Select which summary telemetry cards and analytical widgets appear"
    >
      <div className="space-y-4">
        <div>
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] mb-2">
            Summary Cards
          </h4>
          <div className="space-y-1.5">
            {[
              { id: 'availableBalance', label: 'Available Balance (Monthly Income − Expenses)' },
              { id: 'totalSavings', label: 'Total Savings (Independent Vault Balance)' },
              { id: 'monthlyIncome', label: 'Monthly Income (Selected month)' },
              { id: 'monthlyExpenses', label: 'Monthly Expenses (Selected month)' },
            ].map((card) => (
              <label
                key={card.id}
                className="flex items-center justify-between p-2.5 rounded-lg bg-[var(--color-bg)] border border-[var(--color-border-subtle)] cursor-pointer"
              >
                <span className="text-xs font-medium text-white">{card.label}</span>
                <input
                  type="checkbox"
                  checked={prefs.visibleCards.includes(card.id)}
                  onChange={() => toggleCardPref(card.id)}
                  className="w-4 h-4 accent-[var(--color-primary)] rounded cursor-pointer"
                />
              </label>
            ))}
          </div>
        </div>

        <div>
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] mb-2">
            Dashboard Sections
          </h4>
          <div className="space-y-1.5">
            {[
              { id: 'insights', label: 'Financial Telemetry Insights' },
              { id: 'trends', label: 'Spending & Income Trend Chart' },
              { id: 'categories', label: 'Category Expense Breakdown' },
              { id: 'goals', label: 'Optional Savings Goals' },
              { id: 'recent', label: 'Recent Activity Stream' },
            ].map((sec) => (
              <label
                key={sec.id}
                className="flex items-center justify-between p-2.5 rounded-lg bg-[var(--color-bg)] border border-[var(--color-border-subtle)] cursor-pointer"
              >
                <span className="text-xs font-medium text-white">{sec.label}</span>
                <input
                  type="checkbox"
                  checked={prefs.visibleSections[sec.id]}
                  onChange={() => toggleSectionPref(sec.id)}
                  className="w-4 h-4 accent-[var(--color-primary)] rounded cursor-pointer"
                />
              </label>
            ))}
          </div>
        </div>

        <div className="pt-2 flex justify-end gap-2">
          <button
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-[var(--color-text-muted)] bg-[var(--color-surface-2)]"
          >
            Cancel
          </button>
          <button
            onClick={savePreferences}
            className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--color-primary-text)] transition-colors"
          >
            Save Preferences
          </button>
        </div>
      </div>
    </Modal>
  );
};

export default DashboardCustomizeModal;
