import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  User,
  Mail,
  Lock,
  DollarSign,
  Shield,
  LogOut,
  Loader2,
  Bell,
  Download,
  Trash2,
  Tag,
  AlertTriangle,
  Wallet,
  AlertCircle,
} from 'lucide-react';

const CURRENCIES = [
  { code: 'INR', symbol: '₹', name: 'INR (₹) - Indian Rupee (Default)' },
  { code: 'USD', symbol: '$', name: 'USD ($) - United States Dollar' },
  { code: 'EUR', symbol: '€', name: 'EUR (€) - Euro' },
  { code: 'GBP', symbol: '£', name: 'GBP (£) - British Pound' },
  { code: 'AED', symbol: 'AED', name: 'AED - United Arab Emirates Dirham' },
  { code: 'CAD', symbol: 'CA$', name: 'CAD (CA$) - Canadian Dollar' },
  { code: 'AUD', symbol: 'AU$', name: 'AUD (AU$) - Australian Dollar' },
  { code: 'SGD', symbol: 'SG$', name: 'SGD (SG$) - Singapore Dollar' },
];

const SettingsPage = () => {
  const { user, updateProfile, updateOpeningBalance, changePassword, logout, deleteAccount } = useAuth();
  const { showSuccess, showError } = useToast();
  const navigate = useNavigate();

  // Profile Form
  const [profileName, setProfileName] = useState(user?.name || '');
  const [profileEmail, setProfileEmail] = useState(user?.email || '');
  const [currency, setCurrency] = useState(user?.currency || 'INR');
  const [isUpdatingProfile, setIsUpdatingProfile] = useState(false);

  // Opening Balance Form
  const [openingBalanceInput, setOpeningBalanceInput] = useState(
    user?.openingBalance !== undefined ? String(user.openingBalance) : '0'
  );
  const [isUpdatingOpeningBalance, setIsUpdatingOpeningBalance] = useState(false);

  useEffect(() => {
    if (user?.openingBalance !== undefined) {
      setOpeningBalanceInput(String(user.openingBalance));
    }
  }, [user?.openingBalance]);

  // Password Form
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  // Reminders Settings
  const [reminders, setReminders] = useState(() => {
    try {
      const stored = localStorage.getItem('expensetrack_reminders');
      return stored ? JSON.parse(stored) : {
        dailyExpense: false,
        weeklyReview: false,
        monthlyBudget: false,
        recurringPayments: true,
        reminderTime: '20:00',
      };
    } catch {
      return {
        dailyExpense: false,
        weeklyReview: false,
        monthlyBudget: false,
        recurringPayments: true,
        reminderTime: '20:00',
      };
    }
  });

  // Delete Account Confirmation
  const [deleteConfirmationInput, setDeleteConfirmationInput] = useState('');
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    try {
      setIsUpdatingProfile(true);
      await updateProfile({
        name: profileName,
        email: profileEmail,
        currency,
      });
      showSuccess('Profile updated successfully');
    } catch (err) {
      showError(err.response?.data?.message || 'Failed to update profile');
    } finally {
      setIsUpdatingProfile(false);
    }
  };

  const handleUpdateOpeningBalance = async (e) => {
    e.preventDefault();
    const num = Number(openingBalanceInput);
    if (isNaN(num) || num < 0) {
      showError('Starting balance must be 0 or greater');
      return;
    }

    try {
      setIsUpdatingOpeningBalance(true);
      await updateOpeningBalance(num);
      showSuccess('Starting baseline balance updated successfully');
    } catch (err) {
      showError(err.response?.data?.message || 'Failed to update starting balance');
    } finally {
      setIsUpdatingOpeningBalance(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      showError('New password must be at least 6 characters long');
      return;
    }
    if (newPassword !== confirmPassword) {
      showError('New passwords do not match');
      return;
    }

    try {
      setIsChangingPassword(true);
      await changePassword(currentPassword, newPassword);
      showSuccess('Password updated successfully');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      showError(err.response?.data?.message || 'Failed to change password');
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleReminderToggle = (key) => {
    const updated = { ...reminders, [key]: !reminders[key] };
    setReminders(updated);
    localStorage.setItem('expensetrack_reminders', JSON.stringify(updated));
    showSuccess('Notification preference saved');
  };

  const handleReminderTimeChange = (time) => {
    const updated = { ...reminders, reminderTime: time };
    setReminders(updated);
    localStorage.setItem('expensetrack_reminders', JSON.stringify(updated));
  };

  const handleDeleteAccountSubmit = async (e) => {
    e.preventDefault();
    if (deleteConfirmationInput !== 'DELETE') {
      showError('Please type DELETE in capital letters to confirm.');
      return;
    }

    try {
      setIsDeletingAccount(true);
      await deleteAccount();
      showSuccess('Your account and all associated data have been permanently erased.');
      navigate('/login');
    } catch (err) {
      showError(err.response?.data?.message || 'Failed to delete account');
      setIsDeletingAccount(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
          Settings & Account
        </h1>
        <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
          Manage your personal account, security, starting baseline, currency format and reminders
        </p>
      </div>

      {/* Profile & Currency Settings Card */}
      <div className="p-5 rounded-xl bg-[var(--color-surface)] border border-[#262626] shadow-sm">
        <div className="flex items-center gap-3 pb-4 border-b border-[#262626] mb-4">
          <div className="w-8 h-8 rounded-lg bg-[var(--color-bg)] border border-[#2e2e2e] flex items-center justify-center text-[var(--color-primary)]">
            <User className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white tracking-tight">Profile & Currency</h3>
            <p className="text-xs text-[var(--color-text-muted)]">Update your name, email and display currency</p>
          </div>
        </div>

        <form onSubmit={handleUpdateProfile} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                Full Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[#6b7280] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  required
                  className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg pl-9 pr-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--color-primary)]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#6b7280] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={profileEmail}
                  onChange={(e) => setProfileEmail(e.target.value)}
                  required
                  className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg pl-9 pr-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--color-primary)]"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
              Primary Currency & Number Formatting
            </label>
            <div className="relative">
              <DollarSign className="w-4 h-4 text-[#6b7280] absolute left-3 top-1/2 -translate-y-1/2" />
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg pl-9 pr-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--color-primary)] cursor-pointer"
              >
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code} className="bg-[var(--color-surface)]">
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={isUpdatingProfile}
              className="px-4 py-2 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--color-primary-text)] font-semibold text-xs tracking-wide transition-colors disabled:opacity-50 shadow-sm"
            >
              {isUpdatingProfile ? 'Saving...' : 'Save Profile Changes'}
            </button>
          </div>
        </form>
      </div>

      {/* Starting Balance (Baseline) Card */}
      <div className="p-5 rounded-xl bg-[var(--color-surface)] border border-[#262626] shadow-sm">
        <div className="flex items-center gap-3 pb-4 border-b border-[#262626] mb-4">
          <div className="w-8 h-8 rounded-lg bg-[var(--color-bg)] border border-[#2e2e2e] flex items-center justify-center text-[var(--color-primary)]">
            <Wallet className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white tracking-tight">Account Baseline (Starting Funds)</h3>
            <p className="text-xs text-[var(--color-text-muted)]">Record funds already possessed before using ExpenseTrack</p>
          </div>
        </div>

        <form onSubmit={handleUpdateOpeningBalance} className="space-y-3.5">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
              Starting Baseline Amount ({currency})
            </label>
            <input
              type="number"
              step="any"
              min="0"
              value={openingBalanceInput}
              onChange={(e) => setOpeningBalanceInput(e.target.value)}
              placeholder="0.00"
              required
              className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--color-primary)]"
            />
            <p className="text-[11px] text-[var(--color-text-muted)] mt-1.5 leading-relaxed">
              This records your starting liquid baseline for reference. It is never counted as monthly income and never inflates monthly cash flow analytics.
            </p>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={isUpdatingOpeningBalance}
              className="px-4 py-2 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--color-primary-text)] font-semibold text-xs tracking-wide transition-colors disabled:opacity-50 shadow-sm"
            >
              {isUpdatingOpeningBalance ? 'Saving...' : 'Update Baseline'}
            </button>
          </div>
        </form>
      </div>

      {/* Reminders & Notifications */}
      <div className="p-5 rounded-xl bg-[var(--color-surface)] border border-[#262626] shadow-sm">
        <div className="flex items-center gap-3 pb-4 border-b border-[#262626] mb-4">
          <div className="w-8 h-8 rounded-lg bg-[var(--color-bg)] border border-[#2e2e2e] flex items-center justify-center text-[var(--color-warning)]">
            <Bell className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white tracking-tight">Routine Reminders</h3>
            <p className="text-xs text-[var(--color-text-muted)]">Client-side browser notifications for routine financial habits</p>
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between p-3 rounded-lg bg-[var(--color-bg)] border border-[#262626]">
            <div>
              <p className="text-xs sm:text-sm font-semibold text-white">Daily Expense Logging Reminder</p>
              <p className="text-[11px] text-[var(--color-text-muted)]">Prompt every evening to log out-of-pocket spending</p>
            </div>
            <button
              type="button"
              onClick={() => handleReminderToggle('dailyExpense')}
              className={`w-10 h-5 flex items-center rounded-full p-0.5 transition-colors ${
                reminders.dailyExpense ? 'bg-[var(--color-primary)]' : 'bg-[#2a2a2a]'
              }`}
            >
              <div
                className={`bg-white w-4 h-4 rounded-full shadow transform transition-transform ${
                  reminders.dailyExpense ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between p-3 rounded-lg bg-[var(--color-bg)] border border-[#262626]">
            <div>
              <p className="text-xs sm:text-sm font-semibold text-white">Weekly Financial Review</p>
              <p className="text-[11px] text-[var(--color-text-muted)]">Sunday alert to inspect week-to-date spending</p>
            </div>
            <button
              type="button"
              onClick={() => handleReminderToggle('weeklyReview')}
              className={`w-10 h-5 flex items-center rounded-full p-0.5 transition-colors ${
                reminders.weeklyReview ? 'bg-[var(--color-primary)]' : 'bg-[#2a2a2a]'
              }`}
            >
              <div
                className={`bg-white w-4 h-4 rounded-full shadow transform transition-transform ${
                  reminders.weeklyReview ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between p-3 rounded-lg bg-[var(--color-bg)] border border-[#262626]">
            <div>
              <p className="text-xs sm:text-sm font-semibold text-white">Upcoming Recurring Payment Alert</p>
              <p className="text-[11px] text-[var(--color-text-muted)]">Check for scheduled bills or subscriptions due in next 3 days</p>
            </div>
            <button
              type="button"
              onClick={() => handleReminderToggle('recurringPayments')}
              className={`w-10 h-5 flex items-center rounded-full p-0.5 transition-colors ${
                reminders.recurringPayments ? 'bg-[var(--color-primary)]' : 'bg-[#2a2a2a]'
              }`}
            >
              <div
                className={`bg-white w-4 h-4 rounded-full shadow transform transition-transform ${
                  reminders.recurringPayments ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between p-3 rounded-lg bg-[var(--color-bg)] border border-[#262626]">
            <div>
              <p className="text-xs sm:text-sm font-semibold text-white">Preferred Reminder Time</p>
              <p className="text-[11px] text-[var(--color-text-muted)]">Target time for daily prompts</p>
            </div>
            <input
              type="time"
              value={reminders.reminderTime || '20:00'}
              onChange={(e) => handleReminderTimeChange(e.target.value)}
              className="bg-[var(--color-surface)] border border-[#2e2e2e] rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none focus:border-[var(--color-primary)] cursor-pointer"
            />
          </div>
        </div>
      </div>

      {/* Password & Security Card */}
      <div className="p-5 rounded-xl bg-[var(--color-surface)] border border-[#262626] shadow-sm">
        <div className="flex items-center gap-3 pb-4 border-b border-[#262626] mb-4">
          <div className="w-8 h-8 rounded-lg bg-[var(--color-bg)] border border-[#2e2e2e] flex items-center justify-center text-[var(--color-savings)]">
            <Shield className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white tracking-tight">Security & Password</h3>
            <p className="text-xs text-[var(--color-text-muted)]">
              Ensure your account is protected with a strong password
            </p>
          </div>
        </div>

        <form onSubmit={handleChangePassword} className="space-y-3.5">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
              Current Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#6b7280] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="••••••••"
                required
                className="w-full bg-[var(--color-bg)] border border-[#2e2e2e] rounded-lg pl-9 pr-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--color-primary)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                New Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#6b7280] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min 6 characters"
                  required
                  className="w-full bg-[var(--color-bg)] border border-[#2e2e2e] rounded-lg pl-9 pr-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--color-primary)]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                Confirm New Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#6b7280] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repeat new password"
                  required
                  className="w-full bg-[var(--color-bg)] border border-[#2e2e2e] rounded-lg pl-9 pr-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--color-primary)]"
                />
              </div>
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={isChangingPassword}
              className="px-4 py-2 rounded-lg bg-[var(--color-surface-2)] hover:bg-[#2e2e2e] text-white font-semibold text-xs tracking-wide transition-colors disabled:opacity-50 border border-[#333333]"
            >
              {isChangingPassword ? 'Updating...' : 'Change Password'}
            </button>
          </div>
        </form>
      </div>

      {/* Quick Links: Data Export & Custom Categories */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Link
          to="/export"
          className="p-4 rounded-xl bg-[var(--color-surface)] border border-[#262626] hover:border-[#383838] transition-colors flex items-center justify-between group"
        >
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[var(--color-bg)] border border-[#2e2e2e] flex items-center justify-center text-[var(--color-primary)]">`n              <Download className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs sm:text-sm font-bold text-white group-hover:text-[var(--color-primary)] transition-colors">`n                Export & Full Backup
              </p>
              <p className="text-[11px] text-[var(--color-text-muted)]">Download CSVs or JSON backup file</p>
            </div>
          </div>
          <span className="text-[var(--color-text-muted)] group-hover:text-white text-xs">→</span>
        </Link>

        <Link
          to="/categories"
          className="p-4 rounded-xl bg-[var(--color-surface)] border border-[#262626] hover:border-[#383838] transition-colors flex items-center justify-between group"
        >
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[var(--color-bg)] border border-[#2e2e2e] flex items-center justify-center text-[var(--color-primary)]">
              <Tag className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs sm:text-sm font-bold text-white group-hover:text-[var(--color-primary)] transition-colors">
                Category Taxonomy
              </p>
              <p className="text-[11px] text-[var(--color-text-muted)]">Customize labels, colors and icons</p>
            </div>
          </div>
          <span className="text-[var(--color-text-muted)] group-hover:text-white text-xs">→</span>
        </Link>
      </div>

      {/* Account Session Logout */}
      <div className="p-4 sm:p-5 rounded-xl bg-[var(--color-surface)] border border-[#262626] shadow-sm flex items-center justify-between">
        <div>
          <h4 className="text-xs sm:text-sm font-bold text-white">Sign Out of Session</h4>
          <p className="text-[11px] text-[var(--color-text-muted)]">Terminates authenticated HTTP-only cookie session</p>
        </div>
        <button
          onClick={logout}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--color-bg)] hover:bg-[var(--color-surface-2)] text-[var(--color-text-muted)] hover:text-white font-semibold text-xs transition-colors border border-[#2e2e2e]"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>

      {/* Danger Zone: Account Deletion */}
      <div className="p-5 rounded-xl bg-[var(--color-surface)] border border-[var(--color-expense)]/30 shadow-sm space-y-3.5">
        <div className="flex items-center gap-3 pb-3 border-b border-[#262626]">
          <div className="w-8 h-8 rounded-lg bg-[#291414] flex items-center justify-center text-[var(--color-expense)]">
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-[var(--color-expense)] tracking-tight">Danger Zone</h3>
            <p className="text-[11px] text-[var(--color-text-muted)]">Irreversible account removal & cascading deletion</p>
          </div>
        </div>

        <div className="text-xs text-[var(--color-text-muted)] space-y-1">
          <p>
            Deleting your account permanently erases all financial history, transactions, categories, and goals.
          </p>
          <p className="text-[var(--color-expense)] font-medium">This action cannot be undone.</p>
        </div>

        <button
          type="button"
          onClick={() => setShowDeleteModal(true)}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#291414] hover:bg-[#381a1a] text-[var(--color-expense)] border border-[var(--color-expense)]/30 text-xs font-semibold transition-colors"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Delete Account Permanently</span>
        </button>
      </div>

      {/* Account Deletion Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div className="bg-[var(--color-surface)] border border-[var(--color-expense)]/40 rounded-xl w-full max-w-sm p-5 space-y-4">
            <div className="w-10 h-10 rounded-lg bg-[#291414] flex items-center justify-center mx-auto text-[var(--color-expense)]">
              <AlertTriangle className="w-5 h-5" />
            </div>

            <div className="text-center space-y-1">
              <h3 className="text-sm sm:text-base font-bold text-white">Permanently Delete Account?</h3>
              <p className="text-xs text-[var(--color-text-muted)]">
                All your records and databases will be cascade-deleted immediately.
              </p>
            </div>

            <form onSubmit={handleDeleteAccountSubmit} className="space-y-3.5">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                  Type <span className="text-[var(--color-expense)] font-bold">DELETE</span> to confirm
                </label>
                <input
                  type="text"
                  value={deleteConfirmationInput}
                  onChange={(e) => setDeleteConfirmationInput(e.target.value)}
                  placeholder="DELETE"
                  required
                  className="w-full bg-[var(--color-bg)] border border-[var(--color-expense)]/30 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[var(--color-expense)] text-center tracking-widest font-mono"
                />
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowDeleteModal(false);
                    setDeleteConfirmationInput('');
                  }}
                  className="flex-1 py-2 rounded-lg bg-[var(--color-surface-2)] text-[var(--color-text-muted)] text-xs font-semibold hover:text-white transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={deleteConfirmationInput !== 'DELETE' || isDeletingAccount}
                  className="flex-1 py-2 rounded-lg bg-[var(--color-expense)] hover:bg-[#dc2626] text-white text-xs font-semibold transition-colors disabled:opacity-40 flex items-center justify-center gap-1.5"
                >
                  {isDeletingAccount && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Confirm Delete
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default SettingsPage;
