import { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useTheme } from '../contexts/ThemeContext.jsx';
import { useToast } from '../contexts/ToastContext.jsx';
import {
  updateSettings,
  changePassword,
  exportJsonData,
  downloadCsvExport,
  importJsonData,
  deleteUserAccount,
} from '../services/payments.js';
import { CURRENCIES, DATE_FORMATS, DASHBOARD_PERIODS } from '../utils/constants.js';
import Modal from '../components/common/Modal.jsx';

export default function Settings() {
  const { user, settings, applySettingsUpdate, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const { toast } = useToast();
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [profile, setProfile] = useState({ name: user?.name || '', email: user?.email || '' });
  const [prefs, setPrefs] = useState({
    default_currency: settings?.default_currency || 'IDR',
    date_format: settings?.date_format || 'DD MMM YYYY',
    dashboard_period: settings?.dashboard_period || 'monthly',
    theme: settings?.theme || theme,
  });
  const [passwords, setPasswords] = useState({ current_password: '', new_password: '', confirm_password: '' });

  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [savingPwd, setSavingPwd] = useState(false);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await updateSettings({ name: profile.name.trim(), email: profile.email.trim() });
      applySettingsUpdate(res.user, res.settings);
      toast.success('Profile updated');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePreferences = async (e) => {
    e.preventDefault();
    setSavingPrefs(true);
    try {
      const res = await updateSettings(prefs);
      applySettingsUpdate(res.user, res.settings);
      setTheme(prefs.theme);
      toast.success('Preferences saved');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleThemePick = async (nextTheme) => {
    setTheme(nextTheme);
    setPrefs((p) => ({ ...p, theme: nextTheme }));
    try {
      const res = await updateSettings({ theme: nextTheme });
      applySettingsUpdate(res.user, res.settings);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (passwords.new_password.length < 8) {
      toast.error('New password must be at least 8 characters.');
      return;
    }
    if (passwords.new_password !== passwords.confirm_password) {
      toast.error('New passwords do not match.');
      return;
    }
    setSavingPwd(true);
    try {
      await changePassword({
        current_password: passwords.current_password,
        new_password: passwords.new_password,
      });
      setPasswords({ current_password: '', new_password: '', confirm_password: '' });
      toast.success('Password changed successfully');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingPwd(false);
    }
  };

  const handleExportJson = async () => {
    try {
      const payload = await exportJsonData();
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'subly-backup.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success('Downloaded JSON backup');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await importJsonData(parsed);
      toast.success(res.message || 'Data imported');
    } catch (err) {
      toast.error(err.message || 'Invalid JSON backup file.');
    } finally {
      e.target.value = '';
    }
  };

  const handleDeleteAccount = async (e) => {
    e.preventDefault();
    setDeletingAccount(true);
    try {
      await deleteUserAccount(deletePassword);
      await logout();
      toast.success('Your account has been permanently deleted');
      navigate('/register');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      {/* Profile */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">Profile</h2>
        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
          Update your display name and sign-in email.
        </p>

        <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="set-name" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                Full name
              </label>
              <input
                id="set-name"
                type="text"
                required
                value={profile.name}
                onChange={(e) => setProfile((p) => ({ ...p, name: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="set-email" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                Email address
              </label>
              <input
                id="set-email"
                type="email"
                required
                value={profile.email}
                onChange={(e) => setProfile((p) => ({ ...p, email: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingProfile}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {savingProfile ? 'Saving...' : 'Save profile'}
            </button>
          </div>
        </form>
      </section>

      {/* Change Password */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">Change Password</h2>
        <form onSubmit={handleChangePassword} className="mt-4 space-y-4">
          <div>
            <label htmlFor="pwd-current" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Current password
            </label>
            <input
              id="pwd-current"
              type="password"
              required
              value={passwords.current_password}
              onChange={(e) => setPasswords((p) => ({ ...p, current_password: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="pwd-new" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                New password
              </label>
              <input
                id="pwd-new"
                type="password"
                required
                value={passwords.new_password}
                onChange={(e) => setPasswords((p) => ({ ...p, new_password: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="pwd-confirm" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                Confirm new password
              </label>
              <input
                id="pwd-confirm"
                type="password"
                required
                value={passwords.confirm_password}
                onChange={(e) => setPasswords((p) => ({ ...p, confirm_password: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingPwd}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {savingPwd ? 'Updating...' : 'Update password'}
            </button>
          </div>
        </form>
      </section>

      {/* Appearance */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">Appearance</h2>
        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
          Choose how Subly looks on your device.
        </p>

        <div className="mt-4 grid grid-cols-3 gap-3">
          {[
            { value: 'light', label: 'Light', icon: 'bi-sun' },
            { value: 'dark', label: 'Dark', icon: 'bi-moon' },
            { value: 'system', label: 'System', icon: 'bi-laptop' },
          ].map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => handleThemePick(opt.value)}
              className={`flex flex-col items-center gap-2 rounded-lg border px-4 py-3.5 text-sm font-medium transition-colors ${
                theme === opt.value
                  ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-300'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
              aria-pressed={theme === opt.value}
            >
              <i className={`bi ${opt.icon} text-lg`} aria-hidden="true" />
              <span>{opt.label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Preferences */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">Preferences</h2>
        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
          Default currency, date formatting, and overview window.
        </p>

        <form onSubmit={handleSavePreferences} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="pref-currency" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                Default currency
              </label>
              <select
                id="pref-currency"
                value={prefs.default_currency}
                onChange={(e) => setPrefs((p) => ({ ...p, default_currency: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="pref-date" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                Date format
              </label>
              <select
                id="pref-date"
                value={prefs.date_format}
                onChange={(e) => setPrefs((p) => ({ ...p, date_format: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {DATE_FORMATS.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="pref-period" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                Dashboard period
              </label>
              <select
                id="pref-period"
                value={prefs.dashboard_period}
                onChange={(e) => setPrefs((p) => ({ ...p, dashboard_period: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {DASHBOARD_PERIODS.map((dp) => (
                  <option key={dp.value} value={dp.value}>
                    {dp.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingPrefs}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {savingPrefs ? 'Saving...' : 'Save preferences'}
            </button>
          </div>
        </form>
      </section>

      {/* Data Management */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">Data Management</h2>
        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
          Export your subscription records or restore from a valid JSON backup.
        </p>

        <div className="mt-4 flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => downloadCsvExport('subscriptions').then(() => toast.success('Exported subscriptions CSV')).catch((e) => toast.error(e.message))}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <i className="bi bi-filetype-csv" aria-hidden="true" />
            <span>Export Subscriptions CSV</span>
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <i className="bi bi-download" aria-hidden="true" />
            <span>Export JSON Backup</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <i className="bi bi-upload" aria-hidden="true" />
            <span>Import JSON</span>
          </button>
        </div>

        <div className="mt-6 border-t border-slate-100 pt-5 dark:border-slate-800 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium text-rose-600 dark:text-rose-400">Delete account</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Permanently remove your profile, categories, subscriptions, and payment history.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setDeletePassword('');
              setDeleteOpen(true);
            }}
            className="whitespace-nowrap rounded-lg border border-rose-200 bg-white px-4 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50 dark:border-rose-900/60 dark:bg-slate-900 dark:text-rose-400 dark:hover:bg-rose-950/40 self-start sm:self-auto"
          >
            Delete account
          </button>
        </div>
      </section>

      <Modal
        isOpen={deleteOpen}
        onClose={deletingAccount ? undefined : () => setDeleteOpen(false)}
        title="Confirm account deletion"
        subtitle="Enter your current password to permanently delete your account and all stored data."
        size="sm"
      >
        <form onSubmit={handleDeleteAccount} className="space-y-4">
          <div>
            <label htmlFor="del-pwd" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Password
            </label>
            <input
              id="del-pwd"
              type="password"
              required
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-rose-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteOpen(false)}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={deletingAccount}
              className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-60"
            >
              {deletingAccount ? 'Deleting...' : 'Delete permanently'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
