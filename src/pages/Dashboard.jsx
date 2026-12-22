import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useTheme } from '../contexts/ThemeContext.jsx';
import { useToast } from '../contexts/ToastContext.jsx';
import { getAnalyticsOverview, getCategories } from '../services/payments.js';
import { createSubscription } from '../services/subscriptions.js';
import SummaryCards from '../components/dashboard/SummaryCards.jsx';
import ServiceAvatar from '../components/common/ServiceAvatar.jsx';
import StatusLabel from '../components/common/StatusLabel.jsx';
import EmptyState from '../components/common/EmptyState.jsx';
import LoadingState from '../components/common/LoadingState.jsx';
import SubscriptionFormModal from '../components/subscriptions/SubscriptionFormModal.jsx';
import {
  formatCurrency,
  formatCompactCurrency,
  formatDate,
  formatRelativeDue,
  formatActivityTime,
} from '../utils/formatters.js';

export default function Dashboard() {
  const { settings } = useAuth();
  const { isDark } = useTheme();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [selectedCurrency, setSelectedCurrency] = useState(settings?.default_currency || 'IDR');
  const [data, setData] = useState(null);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [addModalOpen, setAddModalOpen] = useState(false);

  const loadDashboard = useCallback(
    async (currencyOverride) => {
      try {
        const cur = currencyOverride || selectedCurrency;
        const [overview, cats] = await Promise.all([
          getAnalyticsOverview(cur),
          getCategories(),
        ]);
        setData(overview);
        setCategories(cats);
        if (overview?.selectedCurrency && !currencyOverride) {
          setSelectedCurrency(overview.selectedCurrency);
        }
      } catch (err) {
        toast.error(err.message);
      } finally {
        setLoading(false);
      }
    },
    [selectedCurrency, toast]
  );

  useEffect(() => {
    loadDashboard(settings?.default_currency);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings?.default_currency]);

  const handleCurrencyChange = (currency) => {
    setSelectedCurrency(currency);
    loadDashboard(currency);
  };

  const handleCreateSubscription = async (payload) => {
    await createSubscription(payload);
    toast.success(`Added ${payload.name} to your subscriptions`);
    await loadDashboard(payload.currency);
  };

  if (loading) {
    return (
      <div className="space-y-6 anim-backdrop">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-28 rounded-xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="h-2.5 w-24 rounded-full subly-skeleton" />
              <div className="mt-5 h-6 w-32 rounded-full subly-skeleton" />
              <div className="mt-3 h-2 w-20 rounded-full subly-skeleton" />
            </div>
          ))}
        </div>
        <LoadingState rows={3} />
      </div>
    );
  }

  const currencies = data?.availableCurrencies || [selectedCurrency];
  const hasSubscriptions = (data?.totalSubscriptionCount || 0) > 0;
  const axisColor = isDark ? '#94a3b8' : '#64748b';
  const gridColor = isDark ? '#1e293b' : '#f1f5f9';
  const tooltipStyle = {
    backgroundColor: isDark ? '#0f172a' : '#ffffff',
    borderColor: isDark ? '#334155' : '#e2e8f0',
    borderRadius: '8px',
    color: isDark ? '#f8fafc' : '#0f172a',
    fontSize: '12px',
  };

  return (
    <div className="space-y-6">
      {/* Header toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Overview of active recurring expenses and upcoming billing dates.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          {currencies.length > 1 && (
            <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
              {currencies.map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => handleCurrencyChange(code)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    data?.selectedCurrency === code
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
          >
            <i className="bi bi-plus-lg text-xs" aria-hidden="true" />
            <span>Add Subscription</span>
          </button>
        </div>
      </div>

      {/* Summary KPI cards */}
      <SummaryCards
        summary={data?.summary}
        totalActiveCount={data?.totalActiveCount}
        selectedCurrency={data?.selectedCurrency || selectedCurrency}
      />

      {!hasSubscriptions ? (
        <EmptyState
          icon="bi-layers"
          title="No subscriptions yet"
          description="Add your first streaming service, software plan, domain, or VPS to see spending breakdowns and upcoming payment dates."
          actionLabel="Add first subscription"
          onAction={() => setAddModalOpen(true)}
        />
      ) : (
        <div key={data?.selectedCurrency} className="space-y-6 anim-page">
          {/* Charts row */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Recorded Monthly Spending
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Confirmed payments logged over the last 6 months ({data?.selectedCurrency})
                  </p>
                </div>
                <Link
                  to="/analytics"
                  className="text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 whitespace-nowrap"
                >
                  View analytics
                </Link>
              </div>

              {(data?.spendingSeries || []).every((s) => s.actual === 0) ? (
                <div className="flex h-64 flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 px-6 text-center dark:border-slate-800">
                  <i className="bi bi-bar-chart text-2xl text-slate-300 dark:text-slate-600" aria-hidden="true" />
                  <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-300">
                    No confirmed payments yet
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Open a subscription and click &ldquo;Mark as Paid&rdquo; to track real monthly totals.
                  </p>
                </div>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data?.spendingSeries || []} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                      <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                      <YAxis
                        tick={{ fill: axisColor, fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(v) => formatCompactCurrency(v, data?.selectedCurrency)}
                        width={64}
                      />
                      <Tooltip
                        contentStyle={tooltipStyle}
                        formatter={(val) => [formatCurrency(val, data?.selectedCurrency), 'Paid']}
                        cursor={{ fill: isDark ? '#1e293b' : '#f1f5f9', opacity: 0.6 }}
                      />
                      <Bar dataKey="actual" fill="#2563eb" radius={[6, 6, 0, 0]} maxBarSize={44} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-3">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Spending by Category
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Active monthly estimate ({data?.selectedCurrency})
                </p>
              </div>

              {(data?.categoryBreakdown || []).length === 0 ? (
                <div className="flex h-60 items-center justify-center text-sm text-slate-500 dark:text-slate-400">
                  No active spending in {data?.selectedCurrency}.
                </div>
              ) : (
                <>
                  <div className="h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={data.categoryBreakdown}
                          dataKey="monthly"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={48}
                          outerRadius={72}
                          paddingAngle={2}
                        >
                          {data.categoryBreakdown.map((entry) => (
                            <Cell key={entry.name} fill={entry.color || '#64748b'} stroke="none" />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={tooltipStyle}
                          formatter={(val) => formatCurrency(val, data?.selectedCurrency)}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="mt-3 space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                    {data.categoryBreakdown.slice(0, 5).map((cat) => (
                      <div key={cat.name} className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: cat.color || '#64748b' }}
                            aria-hidden="true"
                          />
                          <span className="truncate text-slate-700 dark:text-slate-300">{cat.name}</span>
                        </div>
                        <span className="font-mono font-medium text-slate-900 dark:text-slate-100 tabular-nums shrink-0">
                          {formatCurrency(cat.monthly, data?.selectedCurrency)}
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </section>
          </div>

          {/* Upcoming Payments & Recent Activities */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Upcoming Payments
                </h2>
                <Link
                  to="/calendar"
                  className="text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400"
                >
                  Open calendar
                </Link>
              </div>

              {(data?.upcoming || []).length === 0 ? (
                <p className="px-5 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  No active subscriptions due within the next 30 days.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.upcoming.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigate(`/subscriptions/${item.id}`)}
                      className="flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <ServiceAvatar name={item.name} logo={item.logo} color={item.category_color} size="md" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                            {item.name}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                            {item.category_name} · {formatDate(item.next_payment_date, settings?.date_format)}
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                          {formatCurrency(item.amount, item.currency)}
                        </p>
                        <div className="mt-0.5 flex items-center justify-end gap-2">
                          <span
                            className={`text-xs ${
                              item.days_until_due < 0
                                ? 'font-medium text-rose-600 dark:text-rose-400'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {formatRelativeDue(item.days_until_due)}
                          </span>
                          <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                          <StatusLabel status={item.status} />
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <div className="border-b border-slate-100 px-5 py-4 dark:border-slate-800">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Recent Activity
                </h2>
              </div>

              {(data?.activities || []).length === 0 ? (
                <p className="px-5 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  Your recent actions will appear here.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.activities.slice(0, 6).map((act) => {
                    const icon =
                      act.type === 'paid'
                        ? 'bi-check-circle text-emerald-600 dark:text-emerald-400'
                        : act.type === 'cancelled' || act.type === 'deleted'
                          ? 'bi-x-circle text-rose-600 dark:text-rose-400'
                          : 'bi-pencil-square text-blue-600 dark:text-blue-400';

                    return (
                      <div key={act.id} className="flex items-start gap-3 px-5 py-3.5">
                        <i className={`bi ${icon} mt-0.5 text-sm shrink-0`} aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                            {act.title}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 leading-snug">
                            {act.description}
                          </p>
                          <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">
                            {formatActivityTime(act.created_at)}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      <SubscriptionFormModal
        isOpen={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        onSubmit={handleCreateSubscription}
        categories={categories}
        defaultCurrency={settings?.default_currency || 'IDR'}
      />
    </div>
  );
}
