import { formatCurrency } from '../../utils/formatters.js';

export default function SummaryCards({ summary, totalActiveCount, selectedCurrency }) {
  const cards = [
    {
      label: 'Active Subscriptions',
      value: String(totalActiveCount ?? 0),
      meta: `${summary?.activeCount ?? 0} billed in ${selectedCurrency}`,
      icon: 'bi-layers',
    },
    {
      label: 'Monthly Spending',
      value: formatCurrency(summary?.monthly ?? 0, selectedCurrency),
      meta: `Normalized · ${selectedCurrency}`,
      icon: 'bi-calendar2-week',
      mono: true,
    },
    {
      label: 'Yearly Spending',
      value: formatCurrency(summary?.yearly ?? 0, selectedCurrency),
      meta: `Estimated · ${selectedCurrency}`,
      icon: 'bi-graph-up',
      mono: true,
    },
    {
      label: 'Upcoming Payments',
      value: String(summary?.upcomingCount ?? 0),
      meta: 'Due within 30 days',
      icon: 'bi-clock',
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card, idx) => (
        <div
          key={card.label}
          style={{ animationDelay: `${idx * 45}ms` }}
          className="anim-card rounded-xl border border-slate-200 bg-white p-5 transition-[border-color,box-shadow,transform] duration-200 ease-out hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {card.label}
            </span>
            <i className={`bi ${card.icon} text-sm text-slate-400 dark:text-slate-500`} aria-hidden="true" />
          </div>
          <p
            className={`mt-3 text-2xl font-semibold tracking-tight text-slate-900 dark:text-white tabular-nums ${
              card.mono ? 'font-mono text-xl sm:text-2xl' : 'font-display'
            }`}
          >
            {card.value}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {card.meta}
          </p>
        </div>
      ))}
    </div>
  );
}
