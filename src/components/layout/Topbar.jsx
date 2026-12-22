import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../../contexts/ThemeContext.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { getAnalyticsOverview } from '../../services/payments.js';
import { formatCurrency, formatRelativeDue } from '../../utils/formatters.js';
import SublyLogo from '../common/SublyLogo.jsx';

export default function Topbar({ title, onOpenMenu }) {
  const { isDark, toggleTheme } = useTheme();
  const { user, settings } = useAuth();
  const navigate = useNavigate();
  const [notifOpen, setNotifOpen] = useState(false);
  const [upcomingDue, setUpcomingDue] = useState([]);
  const panelRef = useRef(null);

  useEffect(() => {
    let active = true;
    getAnalyticsOverview(settings?.default_currency)
      .then((data) => {
        if (!active) return;
        const soon = (data?.upcoming || []).filter((item) => item.days_until_due <= 7);
        setUpcomingDue(soon);
      })
      .catch(() => {
        if (active) setUpcomingDue([]);
      });
    return () => {
      active = false;
    };
  }, [title, settings?.default_currency]);

  useEffect(() => {
    if (!notifOpen) return undefined;
    const handleOutside = (e) => {
      if (panelRef.current && !panelRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [notifOpen]);

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/95 sm:px-6 lg:px-8 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMenu}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
          aria-label="Open navigation menu"
        >
          <i className="bi bi-list text-lg" aria-hidden="true" />
        </button>
        <div className="lg:hidden shrink-0">
          <SublyLogo size="sm" />
        </div>
        <h1 className="hidden sm:block truncate font-display text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          {title}
        </h1>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={toggleTheme}
          className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 transition-colors"
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          title={isDark ? 'Light mode' : 'Dark mode'}
        >
          <i className={`bi ${isDark ? 'bi-sun' : 'bi-moon'} text-[16px]`} aria-hidden="true" />
        </button>

        <div className="relative" ref={panelRef}>
          <button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            className="relative flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 transition-colors"
            aria-label="Upcoming payment alerts"
            aria-expanded={notifOpen}
          >
            <i className="bi bi-bell text-[16px]" aria-hidden="true" />
            {upcomingDue.length > 0 && (
              <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-blue-600" aria-hidden="true" />
            )}
          </button>

          {notifOpen && (
            <div className="anim-popover absolute right-0 mt-2 w-80 max-w-[90vw] rounded-xl border border-slate-200 bg-white shadow-lg dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Due within 7 days
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {upcomingDue.length}
                </span>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {upcomingDue.length === 0 ? (
                  <p className="px-4 py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                    No subscriptions due in the next 7 days.
                  </p>
                ) : (
                  upcomingDue.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        navigate(`/subscriptions/${item.id}`);
                      }}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                          {item.name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {formatRelativeDue(item.days_until_due)}
                        </p>
                      </div>
                      <span className="font-mono text-xs font-medium text-slate-800 dark:text-slate-200 tabular-nums shrink-0">
                        {formatCurrency(item.amount, item.currency)}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => navigate('/settings')}
          className="hidden sm:flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors"
          aria-label="Open profile settings"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-600 text-xs font-semibold text-white">
            {(user?.name || 'U').charAt(0).toUpperCase()}
          </span>
          <span className="max-w-[120px] truncate">{user?.name?.split(' ')[0] || 'Profile'}</span>
        </button>
      </div>
    </header>
  );
}
