import { useState, useEffect, useCallback } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useTheme } from '../contexts/ThemeContext.jsx';
import { useToast } from '../contexts/ToastContext.jsx';
import { getAnalyticsSpending, getAnalyticsCategories } from '../services/payments.js';
import { formatCurrency, formatCompactCurrency, getBillingCycleLabel } from '../utils/formatters.js';
import EmptyState from '../components/common/EmptyState.jsx';
import LoadingState from '../components/common/LoadingState.jsx';

export default function Analytics() {
  const { settings } = useAuth();
  const { isDark } = useTheme();
  const { toast } = useToast();

  const [currency, setCurrency] = useState(settings?.default_currency || 'IDR');
  const [months, setMonths] = useState(6);
  const [spending, setSpending] = useState(null);
  const [categoryData, setCategoryData] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadAnalytics = useCallback(
    async (curOverride, monthsOverride) => {
      try {
        const cur = curOverride || currency;
        const m = monthsOverride || months;
        const [spendRes, catRes] = await Promise.all([
          getAnalyticsSpending({ currency: cur, months: m }),
          getAnalyticsCategories(cur),
        ]);
        setSpending(spendRes);
        setCategoryData(catRes?.breakdown || []);
        if (spendRes?.selectedCurrency && !curOverride) {
          setCurrency(spendRes.selectedCurrency);
        }
      } catch (err) {
        toast.error(err.message);
      } finally {
        setLoading(false);
      }
    },
    [currency, months, toast]
  );

  useEffect(() => {
    loadAnalytics(settings?.default_currency, months);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings?.default_currency]);

  if (loading) {
    return <LoadingState rows={4} />;
  }

  const currencies = spending?.availableCurrencies || [currency];
  const activeCurrency = spending?.selectedCurrency || currency;
  const totals = spending?.totalsByCurrency?.[activeCurrency] || { activeCount: 0, monthly: 0, yearly: 0 };
  const series = spending?.series || [];
  const lastMonthActual = series.length >= 1 ? series[series.length - 1].actual : 0;
  const prevMonthActual = series.length >= 2 ? series[series.length - 2].actual : 0;
  const monthDelta = lastMonthActual - prevMonthActual;

  const axisColor = isDark ? '#94a3b8' : '#64748b';
  const gridColor = isDark ? '#1e293b' : '#f1f5f9';
  const tooltipStyle = {
    backgroundColor: isDark ? '#0f172a' : '#ffffff',
    borderColor: isDark ? '#334155' : '#e2e8f0',
    borderRadius: '8px',
    color: isDark ? '#f8fafc' : '#0f172a',
    fontSize: '12px',
  };

  const hasData = (spending?.byService || []).length > 0 || series.some((s) => s.actual > 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Totals are calculated strictly within each currency to keep reporting accurate.
        </p>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {currencies.length > 0 && (
            <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
              {currencies.map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => {
                    setCurrency(code);
                    loadAnalytics(code, months);
                  }}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    activeCurrency === code
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>
          )}

          <select
            value={months}
            onChange={(e) => {
              const nextM = Number(e.target.value);
              setMonths(nextM);
              loadAnalytics(activeCurrency, nextM);
            }}
            aria-label="Trend period"
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value={6}>Last 6 months</option>
            <option value={12}>Last 12 months</option>
          </select>
        </div>
      </div>

      {/* Metrics row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Monthly estimate</p>
          <p className="mt-2 font-mono text-xl font-semibold text-slate-900 dark:text-white tabular-nums">
            {formatCurrency(totals.monthly, activeCurrency)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {totals.activeCount} active in {activeCurrency}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Yearly estimate</p>
          <p className="mt-2 font-mono text-xl font-semibold text-slate-900 dark:text-white tabular-nums">
            {formatCurrency(totals.yearly, activeCurrency)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Normalized across cycles
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Highest-cost service</p>
          <p className="mt-2 truncate font-display text-lg font-semibold text-slate-900 dark:text-white">
            {spending?.highestService?.name || '—'}
          </p>
          <p className="mt-1 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {spending?.highestService
              ? `${formatCurrency(spending.highestService.monthly_equivalent, activeCurrency)} / mo`
              : 'No active services'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Month-over-month paid</p>
          <p className="mt-2 font-mono text-xl font-semibold text-slate-900 dark:text-white tabular-nums">
            {formatCurrency(lastMonthActual, activeCurrency)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {monthDelta === 0
              ? 'Same as previous month'
              : `${monthDelta > 0 ? '+' : ''}${formatCurrency(monthDelta, activeCurrency)} vs last month`}
          </p>
        </div>
      </div>

      {!hasData ? (
        <EmptyState
          icon="bi-bar-chart-line"
          title={`No ${activeCurrency} analytics yet`}
          description="Add active subscriptions or record payments in this currency to view trends and cost breakdowns."
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Spending Trend ({activeCurrency})
              </h2>
              <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
                Actual confirmed payments recorded per month
              </p>
              {series.every((s) => s.actual === 0) ? (
                <div className="flex h-64 flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 px-6 text-center dark:border-slate-800">
                  <i className="bi bi-graph-up text-2xl text-slate-300 dark:text-slate-600" aria-hidden="true" />
                  <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-300">
                    No recorded {activeCurrency} payments yet
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Log a payment to visualize monthly spending trends.
                  </p>
                </div>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={series} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                      <defs>
                        <linearGradient id="sublySpendFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#2563eb" stopOpacity={0.22} />
                          <stop offset="95%" stopColor="#2563eb" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                      <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                      <YAxis
                        tick={{ fill: axisColor, fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(v) => formatCompactCurrency(v, activeCurrency)}
                        width={64}
                      />
                      <Tooltip
                        contentStyle={tooltipStyle}
                        formatter={(val) => [formatCurrency(val, activeCurrency), 'Paid']}
                      />
                      <Area
                        type="monotone"
                        dataKey="actual"
                        stroke="#2563eb"
                        strokeWidth={2}
                        fillOpacity={1}
                        fill="url(#sublySpendFill)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                By Category ({activeCurrency})
              </h2>
              <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
                Share of active monthly spend
              </p>
              {categoryData.length === 0 ? (
                <div className="flex h-56 items-center justify-center text-sm text-slate-500 dark:text-slate-400">
                  No active categories.
                </div>
              ) : (
                <>
                  <div className="h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={categoryData}
                          dataKey="monthly"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={46}
                          outerRadius={70}
                          paddingAngle={2}
                        >
                          {categoryData.map((entry) => (
                            <Cell key={entry.name} fill={entry.color || '#64748b'} stroke="none" />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={tooltipStyle}
                          formatter={(val) => formatCurrency(val, activeCurrency)}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="mt-3 space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                    {categoryData.map((cat) => (
                      <div key={cat.name} className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: cat.color || '#64748b' }} />
                          <span className="truncate text-slate-700 dark:text-slate-300">{cat.name}</span>
                        </div>
                        <span className="font-mono font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                          {formatCurrency(cat.monthly, activeCurrency)}
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </section>
          </div>

          <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Active Spending by Service ({activeCurrency})
            </h2>
            <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
              Normalized monthly cost comparison
            </p>
            {(spending?.byService || []).length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No active subscriptions in {activeCurrency}.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={spending.byService.slice(0, 8)}
                      layout="vertical"
                      margin={{ top: 0, right: 16, left: 8, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={gridColor} horizontal={false} />
                      <XAxis
                        type="number"
                        tick={{ fill: axisColor, fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(v) => formatCompactCurrency(v, activeCurrency)}
                      />
                      <YAxis
                        type="category"
                        dataKey="name"
                        tick={{ fill: axisColor, fontSize: 12 }}
                        axisLine={false}
                        tickLine={false}
                        width={110}
                      />
                      <Tooltip
                        contentStyle={tooltipStyle}
                        formatter={(val) => [formatCurrency(val, activeCurrency), 'Monthly est.']}
                      />
                      <Bar dataKey="monthly_equivalent" fill="#2563eb" radius={[0, 5, 5, 0]} maxBarSize={24} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {spending.byService.slice(0, 8).map((sub) => (
                    <div key={sub.id} className="flex items-center justify-between py-2.5 text-sm">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-900 dark:text-slate-100">{sub.name}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {sub.category_name} · {getBillingCycleLabel(sub.billing_cycle, sub.custom_interval)}
                        </p>
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {formatCurrency(sub.monthly_equivalent, activeCurrency)}/mo
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {formatCurrency(sub.yearly_equivalent, activeCurrency)}/yr
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
