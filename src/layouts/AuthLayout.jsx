import { Outlet, useLocation } from 'react-router-dom';
import SublyLogo from '../components/common/SublyLogo.jsx';
import { useTheme } from '../contexts/ThemeContext.jsx';

export default function AuthLayout() {
  const { isDark, toggleTheme } = useTheme();
  const { pathname } = useLocation();

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="flex h-16 items-center justify-between px-6 sm:px-10">
        <SublyLogo size="md" />
        <button
          type="button"
          onClick={toggleTheme}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          <i className={`bi ${isDark ? 'bi-sun' : 'bi-moon'} text-sm`} aria-hidden="true" />
        </button>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div key={pathname} className="w-full max-w-[420px] anim-page">
          <Outlet />
          <p className="mt-8 text-center text-xs text-slate-500 dark:text-slate-400">
            All your subscriptions, under control.
          </p>
        </div>
      </main>
    </div>
  );
}
