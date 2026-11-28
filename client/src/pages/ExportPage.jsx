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
          <Download className="w-6 h-6 text-[#10b981]" />
          <span>Data Export & Portability</span>
        </h1>
        <p className="text-xs text-[#9ca3af] mt-0.5">
          Export spreadsheet CSV reports and generate complete offline JSON archives
        </p>
      </div>

      {/* Date Range Selector for CSV */}
      <div className="p-4 sm:p-5 rounded-xl bg-[#1a1a1a] border border-[#262626] shadow-sm space-y-2.5">
        <h3 className="text-xs font-bold text-white uppercase tracking-wider">Date-Range Scope (Optional)</h3>
        <p className="text-xs text-[#808080]">
          Leave blank to export all-time financial records, or pick dates to narrow the export
        </p>

        <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-1">
          <div className="w-full sm:w-auto flex items-center gap-2">
            <span className="text-xs text-[#9ca3af]">From:</span>
            <input
              type="date"
              value={dateRange.startDate}
              onChange={(e) => setDateRange({ ...dateRange, startDate: e.target.value })}
              className="bg-[#141414] border border-[#7a7a7a] rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#10b981]"
            />
          </div>

          <div className="w-full sm:w-auto flex items-center gap-2">
            <span className="text-xs text-[#9ca3af]">To:</span>
            <input
              type="date"
              value={dateRange.endDate}
              onChange={(e) => setDateRange({ ...dateRange, endDate: e.target.value })}
              className="bg-[#141414] border border-[#7a7a7a] rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#10b981]"
            />
          </div>

          {(dateRange.startDate || dateRange.endDate) && (
            <button
              onClick={() => setDateRange({ startDate: '', endDate: '' })}
              className="text-xs text-[#9ca3af] hover:text-white underline ml-auto"
            >
              Clear Range
            </button>
          )}
        </div>
      </div>

      {/* CSV Export Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Expenses CSV */}
        <div className="p-4 rounded-xl bg-[#1a1a1a] border border-[#262626] shadow-sm flex flex-col justify-between">
          <div>
            <div className="w-8 h-8 rounded-lg bg-[#291414] border border-[#ef4444]/20 flex items-center justify-center text-[#ef4444] mb-3">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <h4 className="text-sm font-bold text-white">Expenses CSV</h4>
            <p className="text-xs text-[#808080] mt-1">
              Export all expense purchases with titles, dates, categories, payment methods, and notes.
            </p>
          </div>

          <button
            onClick={() => handleDownloadCSV('expenses')}
            disabled={isExporting === 'expenses'}
            className="mt-4 w-full py-2 px-3 rounded-lg bg-[#141414] hover:bg-[#222222] text-[#f5f5f5] border border-[#2e2e2e] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
          >
            {isExporting === 'expenses' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5 text-[#ef4444]" />
            )}
            <span>Download Expenses CSV</span>
          </button>
        </div>

        {/* Income CSV */}
        <div className="p-4 rounded-xl bg-[#1a1a1a] border border-[#262626] shadow-sm flex flex-col justify-between">
          <div>
            <div className="w-8 h-8 rounded-lg bg-[#142318] border border-[#22c55e]/20 flex items-center justify-center text-[#22c55e] mb-3">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <h4 className="text-sm font-bold text-white">Income CSV</h4>
            <p className="text-xs text-[#808080] mt-1">
              Export all income streams including salary, freelance invoices, and business earnings.
            </p>
          </div>

          <button
            onClick={() => handleDownloadCSV('income')}
            disabled={isExporting === 'income'}
            className="mt-4 w-full py-2 px-3 rounded-lg bg-[#141414] hover:bg-[#222222] text-[#f5f5f5] border border-[#2e2e2e] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
          >
            {isExporting === 'income' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5 text-[#22c55e]" />
            )}
            <span>Download Income CSV</span>
          </button>
        </div>

        {/* Savings History CSV */}
        <div className="p-4 rounded-xl bg-[#1a1a1a] border border-[#262626] shadow-sm flex flex-col justify-between">
          <div>
            <div className="w-8 h-8 rounded-lg bg-[#141d2e] border border-[#3b82f6]/20 flex items-center justify-center text-[#3b82f6] mb-3">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <h4 className="text-sm font-bold text-white">Savings History CSV</h4>
            <p className="text-xs text-[#808080] mt-1">
              Audit log of all deposits, withdrawals, and allocations tied to optional goals.
            </p>
          </div>

          <button
            onClick={() => handleDownloadCSV('savings')}
            disabled={isExporting === 'savings'}
            className="mt-4 w-full py-2 px-3 rounded-lg bg-[#141414] hover:bg-[#222222] text-[#f5f5f5] border border-[#2e2e2e] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
          >
            {isExporting === 'savings' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5 text-[#3b82f6]" />
            )}
            <span>Download Savings CSV</span>
          </button>
        </div>

        {/* Goals Progress CSV */}
        <div className="p-4 rounded-xl bg-[#1a1a1a] border border-[#262626] shadow-sm flex flex-col justify-between">
          <div>
            <div className="w-8 h-8 rounded-lg bg-[#1f1629] border border-[#8b5cf6]/20 flex items-center justify-center text-[#8b5cf6] mb-3">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <h4 className="text-sm font-bold text-white">Savings Goals CSV</h4>
            <p className="text-xs text-[#808080] mt-1">
              Export targets, current saved amounts, remaining balances, and status of goals.
            </p>
          </div>

          <button
            onClick={() => handleDownloadCSV('goals')}
            disabled={isExporting === 'goals'}
            className="mt-4 w-full py-2 px-3 rounded-lg bg-[#141414] hover:bg-[#222222] text-[#f5f5f5] border border-[#2e2e2e] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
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
        <div className="p-4 rounded-xl bg-[#1a1a1a] border border-[#262626] shadow-sm flex flex-col justify-between sm:col-span-2">
          <div>
            <div className="w-8 h-8 rounded-lg bg-[#261f14] border border-[#f59e0b]/20 flex items-center justify-center text-[#f59e0b] mb-3">
              <FileText className="w-4 h-4" />
            </div>
            <h4 className="text-sm font-bold text-white">Monthly Consolidated Statement</h4>
            <p className="text-xs text-[#808080] mt-1">
              Comprehensive double-entry statement listing all inflows, outflows, and net cash flow balances.
            </p>
          </div>

          <button
            onClick={() => handleDownloadCSV('monthly')}
            disabled={isExporting === 'monthly'}
            className="mt-4 w-full py-2 px-3 rounded-lg bg-[#141414] hover:bg-[#222222] text-[#f5f5f5] border border-[#2e2e2e] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
          >
            {isExporting === 'monthly' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5 text-[#f59e0b]" />
            )}
            <span>Download Consolidated Statement</span>
          </button>
        </div>
      </div>

      {/* COMPLETE ACCOUNT ARCHIVE & RESTORE */}
      <div className="p-5 rounded-xl bg-[#1a1a1a] border border-[#262626] shadow-sm space-y-3.5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#141414] border border-[#2e2e2e] flex items-center justify-center text-[#10b981]">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white tracking-tight">
                Full Account Backup & Disaster Recovery
              </h3>
              <p className="text-xs text-[#808080]">
                Generate a portable JSON archive containing your entire profile, expenses, income, savings, goals, recurring schedules, and categories.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-1">
          <button
            onClick={handleDownloadFullBackup}
            disabled={isBackupLoading}
            className="w-full sm:w-auto px-4 py-2 rounded-lg bg-[#10b981] hover:bg-[#34d399] text-[#0b1f17] font-semibold text-xs tracking-wide transition-colors flex items-center justify-center gap-1.5 active:scale-95 disabled:opacity-50 shadow-sm"
          >
            {isBackupLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            <span>Download Account Archive (.json)</span>
          </button>

          <button
            onClick={() => setIsRestoreModalOpen(true)}
            className="w-full sm:w-auto px-4 py-2 rounded-lg bg-[#141414] hover:bg-[#222222] text-[#f5f5f5] border border-[#2e2e2e] font-semibold text-xs tracking-wide transition-colors flex items-center justify-center gap-1.5 active:scale-95"
          >
            <Upload className="w-3.5 h-3.5 text-[#9ca3af]" />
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
          <div className="p-3 rounded-lg bg-[#241414] border border-[#ef4444]/30 text-[#ef4444] text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Restoring an archive will overwrite your active database records with the data inside the uploaded backup file.
            </span>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#9ca3af] mb-1">
              Select Backup Archive (.json)
            </label>
            <input
              type="file"
              accept=".json"
              onChange={handleFileChange}
              required
              className="w-full bg-[#141414] border border-[#2e2e2e] rounded-lg px-2.5 py-1.5 text-xs text-white file:mr-2.5 file:py-1 file:px-2.5 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-[#222222] file:text-white cursor-pointer"
            />
          </div>

          {restoreContent && (
            <div className="p-2.5 rounded-lg bg-[#141414] border border-[#262626] text-xs space-y-0.5">
              <p className="text-white font-semibold">Archive validated:</p>
              <p className="text-[#808080]">
                Expenses: {restoreContent.expenses?.length || 0} • Income: {restoreContent.incomes?.length || 0} • Savings: {restoreContent.savings?.length || 0}
              </p>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#9ca3af] mb-1">
              Type <strong className="text-[#ef4444]">RESTORE</strong> to confirm:
            </label>
            <input
              type="text"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder="RESTORE"
              required
              className="w-full bg-[#141414] border border-[#2e2e2e] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#ef4444]"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsRestoreModalOpen(false)}
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-[#9ca3af] bg-[#222222]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={confirmText !== 'RESTORE' || !restoreContent || isRestoring}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#ef4444] hover:bg-[#dc2626] text-white transition-colors disabled:opacity-40"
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
