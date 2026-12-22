import { useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import Sidebar from '../components/layout/Sidebar.jsx';
import Topbar from '../components/layout/Topbar.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useToast } from '../contexts/ToastContext.jsx';

const ROUTE_TITLES = [
  { match: (p) => p === '/', title: 'Dashboard' },
  { match: (p) => p === '/subscriptions', title: 'My Subscriptions' },
  { match: (p) => p.startsWith('/subscriptions/'), title: 'Subscription Details' },
  { match: (p) => p === '/calendar', title: 'Payment Calendar' },
  { match: (p) => p === '/payments', title: 'Payment History' },
  { match: (p) => p === '/analytics', title: 'Analytics' },
  { match: (p) => p === '/categories', title: 'Categories' },
  { match: (p) => p === '/settings', title: 'Settings' },
];

export default function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { pathname } = useLocation();
  const { user, logout } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const currentTitle = ROUTE_TITLES.find((r) => r.match(pathname))?.title || 'Subly';

  const handleLogout = async () => {
    try {
      await logout();
      toast.success('Signed out successfully');
      navigate('/login');
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        user={user}
        onLogout={handleLogout}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar title={currentTitle} onOpenMenu={() => setSidebarOpen(true)} />
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div key={pathname} className="anim-page">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
