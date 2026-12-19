import React, { useState } from 'react';
import {
  Download,
  Upload,
  FileSpreadsheet,
  FileText,
  Database,
  AlertTriangle,
  Loader2,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import Modal from '../components/common/Modal';

const ExportPage = () => {
  const { user } = useAuth();
  const { showSuccess, showError } = useToast();

  const [dateRange, setDateRange] = useState({
    startDate: '',
    endDate: '',
  });

  const [isExporting, setIsExporting] = useState('');
  const [isBackupLoading, setIsBackupLoading] = useState(false);

  // Restore Modal State
  const [isRestoreModalOpen, setIsRestoreModalOpen] = useState(false);
  const [restoreFile, setRestoreFile] = useState(null);
  const [restoreContent, setRestoreContent] = useState(null);
  const [confirmText, setConfirmText] = useState('');
  const [isRestoring, setIsRestoring] = useState(false);

  const handleDownloadCSV = async (type) => {
    try {
      setIsExporting(type);
      const params = new URLSearchParams({ type });
      if (dateRange.startDate) params.append('startDate', dateRange.startDate);
      if (dateRange.endDate) params.append('endDate', dateRange.endDate);

      const response = await api.get(`/export/csv?${params.toString()}`, {
        responseType: 'blob',
      });

      const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8;' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `expensetrack-${type}-${new Date().toISOString().split('T')[0]}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      showSuccess(`Exported ${type.toUpperCase()} CSV successfully`);
    } catch (err) {
      showError(err.message || 'Failed to download CSV');
    } finally {
      setIsExporting('');
    }
  };

  const handleDownloadFullBackup = async () => {
    try {
      setIsBackupLoading(true);
      const response = await api.get('/export/backup');
      const jsonStr = JSON.stringify(response.data, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `expensetrack-full-backup-${new Date().toISOString().split('T')[0]}.json`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      showSuccess('Account backup archive generated');
    } catch (err) {
      showError(err.message || 'Failed to generate backup');
    } finally {
      setIsBackupLoading(false);
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target.result);
        setRestoreContent(parsed);
        setRestoreFile(file);
      } catch (err) {
        showError('Invalid JSON archive file');
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmRestore = async (e) => {
    e.preventDefault();
    if (confirmText !== 'RESTORE' || !restoreContent) return;

    try {
      setIsRestoring(true);
      await api.post('/export/restore', restoreContent);
      showSuccess('Account restored successfully! Reloading...');
      setIsRestoreModalOpen(false);
      setTimeout(() => {
        window.location.assign('/');
      }, 1000);
    } catch (err) {
      showError(err.response?.data?.message || err.message || 'Failed to restore');
    } finally {
      setIsRestoring(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight flex items-center gap-2">
          <Download className="w-6 h-6 text-[var(--color-primary)]" />
          <span>Data Export & Portability</span>
        </h1>
        <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
          Export spreadsheet CSV reports and generate complete offline JSON archives
        </p>
      </div>

      {/* Date Range Selector for CSV */}
      <div className="p-4 sm:p-5 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border-subtle)] shadow-sm space-y-2.5">
        <h3 className="text-xs font-bold text-white uppercase tracking-wider">Date-Range Scope (Optional)</h3>
        <p className="text-xs text-[var(--color-text-muted)]">
          Leave blank to export all-time financial records, or pick dates to narrow the export
        </p>

        <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-1">
          <div className="w-full sm:w-auto flex items-center gap-2">
            <span className="text-xs text-[var(--color-text-muted)]">From:</span>
            <input
              type="date"
              value={dateRange.startDate}
              onChange={(e) => setDateRange({ ...dateRange, startDate: e.target.value })}
              className="bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[var(--color-primary)]"
            />
          </div>

          <div className="w-full sm:w-auto flex items-center gap-2">
            <span className="text-xs text-[var(--color-text-muted)]">To:</span>
            <input
              type="date"
              value={dateRange.endDate}
              onChange={(e) => setDateRange({ ...dateRange, endDate: e.target.value })}
              className="bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[var(--color-primary)]"
            />
          </div>

          {(dateRange.startDate || dateRange.endDate) && (
            <button
              onClick={() => setDateRange({ startDate: '', endDate: '' })}
              className="text-xs text-[var(--color-text-muted)] hover:text-white underline ml-auto"
            >
              Clear Range
            </button>
          )}
        </div>
      </div>

      {/* CSV Export Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Expenses CSV */}
        <div className="p-4 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border-subtle)] shadow-sm flex flex-col justify-between">
          <div>
            <div className="w-8 h-8 rounded-lg bg-[var(--color-danger-bg)] border border-[var(--color-expense)]/20 flex items-center justify-center text-[var(--color-expense)] mb-3">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <h4 className="text-sm font-bold text-white">Expenses CSV</h4>
            <p className="text-xs text-[var(--color-text-muted)] mt-1">
              Export all expense purchases with titles, dates, categories, payment methods, and notes.
            </p>
          </div>

          <button
            onClick={() => handleDownloadCSV('expenses')}
            disabled={isExporting === 'expenses'}
            className="mt-4 w-full py-2 px-3 rounded-lg bg-[var(--color-bg)] hover:bg-[var(--color-surface-2)] text-[var(--color-text)] border border-[var(--color-border-muted)] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
          >
            {isExporting === 'expenses' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5 text-[var(--color-expense)]" />
            )}
            <span>Download Expenses CSV</span>
          </button>
        </div>

        {/* Income CSV */}
        <div className="p-4 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border-subtle)] shadow-sm flex flex-col justify-between">
          <div>
            <div className="w-8 h-8 rounded-lg bg-[var(--color-success-bg)] border border-[var(--color-success)]/20 flex items-center justify-center text-[var(--color-success)] mb-3">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <h4 className="text-sm font-bold text-white">Income CSV</h4>
            <p className="text-xs text-[var(--color-text-muted)] mt-1">
              Export all income streams including salary, freelance invoices, and business earnings.
            </p>
          </div>

          <button
            onClick={() => handleDownloadCSV('income')}
            disabled={isExporting === 'income'}
            className="mt-4 w-full py-2 px-3 rounded-lg bg-[var(--color-bg)] hover:bg-[var(--color-surface-2)] text-[var(--color-text)] border border-[var(--color-border-muted)] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
          >
            {isExporting === 'income' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5 text-[var(--color-success)]" />
            )}
            <span>Download Income CSV</span>
          </button>
        </div>

        {/* Savings History CSV */}
        <div className="p-4 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border-subtle)] shadow-sm flex flex-col justify-between">
          <div>
            <div className="w-8 h-8 rounded-lg bg-[var(--color-savings-bg)] border border-[var(--color-savings)]/20 flex items-center justify-center text-[var(--color-savings)] mb-3">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <h4 className="text-sm font-bold text-white">Savings History CSV</h4>
            <p className="text-xs text-[var(--color-text-muted)] mt-1">
              Audit log of all deposits, withdrawals, and allocations tied to optional goals.
            </p>
          </div>

          <button
            onClick={() => handleDownloadCSV('savings')}
            disabled={isExporting === 'savings'}
            className="mt-4 w-full py-2 px-3 rounded-lg bg-[var(--color-bg)] hover:bg-[var(--color-surface-2)] text-[var(--color-text)] border border-[var(--color-border-muted)] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
          >
            {isExporting === 'savings' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5 text-[var(--color-savings)]" />
            )}
            <span>Download Savings CSV</span>
          </button>
        </div>

        {/* Goals Progress CSV */}
        <div className="p-4 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border-subtle)] shadow-sm flex flex-col justify-between">
          <div>
            <div className="w-8 h-8 rounded-lg bg-[var(--color-surface-card)] border border-[#8b5cf6]/20 flex items-center justify-center text-[#8b5cf6] mb-3">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <h4 className="text-sm font-bold text-white">Savings Goals CSV</h4>
            <p className="text-xs text-[var(--color-text-muted)] mt-1">
              Export targets, current saved amounts, remaining balances, and status of goals.
            </p>
          </div>

          <button
            onClick={() => handleDownloadCSV('goals')}
            disabled={isExporting === 'goals'}
            className="mt-4 w-full py-2 px-3 rounded-lg bg-[var(--color-bg)] hover:bg-[var(--color-surface-2)] text-[var(--color-text)] border border-[var(--color-border-muted)] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
          >
            {isExporting === 'goals' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5 text-[#8b5cf6]" />
            )}
            <span>Download Goals CSV</span>
          </button>
        </div>

        {/* Monthly Financial Statement */}
        <div className="p-4 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border-subtle)] shadow-sm flex flex-col justify-between sm:col-span-2">
          <div>
            <div className="w-8 h-8 rounded-lg bg-[var(--color-warning-bg)] border border-[var(--color-warning)]/20 flex items-center justify-center text-[var(--color-warning)] mb-3">
              <FileText className="w-4 h-4" />
            </div>
            <h4 className="text-sm font-bold text-white">Monthly Consolidated Statement</h4>
            <p className="text-xs text-[var(--color-text-muted)] mt-1">
              Comprehensive double-entry statement listing all inflows, outflows, and net cash flow balances.
            </p>
          </div>

          <button
            onClick={() => handleDownloadCSV('monthly')}
            disabled={isExporting === 'monthly'}
            className="mt-4 w-full py-2 px-3 rounded-lg bg-[var(--color-bg)] hover:bg-[var(--color-surface-2)] text-[var(--color-text)] border border-[var(--color-border-muted)] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
          >
            {isExporting === 'monthly' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5 text-[var(--color-warning)]" />
            )}
            <span>Download Consolidated Statement</span>
          </button>
        </div>
      </div>

      {/* COMPLETE ACCOUNT ARCHIVE & RESTORE */}
      <div className="p-5 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border-subtle)] shadow-sm space-y-3.5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[var(--color-bg)] border border-[var(--color-border-muted)] flex items-center justify-center text-[var(--color-primary)]">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white tracking-tight">
                Full Account Backup & Disaster Recovery
              </h3>
              <p className="text-xs text-[var(--color-text-muted)]">
                Generate a portable JSON archive containing your entire profile, expenses, income, savings, goals, recurring schedules, and categories.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-1">
          <button
            onClick={handleDownloadFullBackup}
            disabled={isBackupLoading}
            className="w-full sm:w-auto px-4 py-2 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--color-primary-text)] font-semibold text-xs tracking-wide transition-colors flex items-center justify-center gap-1.5 active:scale-95 disabled:opacity-50 shadow-sm"
          >
            {isBackupLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            <span>Download Account Archive (.json)</span>
          </button>

          <button
            onClick={() => setIsRestoreModalOpen(true)}
            className="w-full sm:w-auto px-4 py-2 rounded-lg bg-[var(--color-bg)] hover:bg-[var(--color-surface-2)] text-[var(--color-text)] border border-[var(--color-border-muted)] font-semibold text-xs tracking-wide transition-colors flex items-center justify-center gap-1.5 active:scale-95"
          >
            <Upload className="w-3.5 h-3.5 text-[var(--color-text-muted)]" />
            <span>Restore From Archive</span>
          </button>
        </div>
      </div>

      {/* RESTORE CONFIRMATION MODAL */}
      <Modal
        isOpen={isRestoreModalOpen}
        onClose={() => setIsRestoreModalOpen(false)}
        title="Restore Account From Backup"
        subtitle="Upload an ExpenseTrack JSON archive to restore your financial database"
      >
        <form onSubmit={handleConfirmRestore} className="space-y-3.5">
          <div className="p-3 rounded-lg bg-[var(--color-danger-surface)] border border-[var(--color-expense)]/30 text-[var(--color-expense)] text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Restoring an archive will overwrite your active database records with the data inside the uploaded backup file.
            </span>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
              Select Backup Archive (.json)
            </label>
            <input
              type="file"
              accept=".json"
              onChange={handleFileChange}
              required
              className="w-full bg-[var(--color-bg)] border border-[var(--color-border-muted)] rounded-lg px-2.5 py-1.5 text-xs text-white file:mr-2.5 file:py-1 file:px-2.5 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-[var(--color-surface-2)] file:text-white cursor-pointer"
            />
          </div>

          {restoreContent && (
            <div className="p-2.5 rounded-lg bg-[var(--color-bg)] border border-[var(--color-border-subtle)] text-xs space-y-0.5">
              <p className="text-white font-semibold">Archive validated:</p>
              <p className="text-[var(--color-text-muted)]">
                Expenses: {restoreContent.expenses?.length || 0} • Income: {restoreContent.incomes?.length || 0} • Savings: {restoreContent.savings?.length || 0}
              </p>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
              Type <strong className="text-[var(--color-expense)]">RESTORE</strong> to confirm:
            </label>
            <input
              type="text"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder="RESTORE"
              required
              className="w-full bg-[var(--color-bg)] border border-[var(--color-border-muted)] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--color-expense)]"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsRestoreModalOpen(false)}
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-[var(--color-text-muted)] bg-[var(--color-surface-2)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={confirmText !== 'RESTORE' || !restoreContent || isRestoring}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[var(--color-expense)] hover:bg-[var(--color-expense-hover)] text-white transition-colors disabled:opacity-40"
            >
              {isRestoring ? 'Restoring Records...' : 'Confirm & Restore'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default ExportPage;
