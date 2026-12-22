import { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  format,
  addMonths,
  subMonths,
  isSameMonth,
  isToday,
} from 'date-fns';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useToast } from '../contexts/ToastContext.jsx';
import { getSubscriptions } from '../services/subscriptions.js';
import { getPayments } from '../services/payments.js';
import { formatCurrency, formatDate } from '../utils/formatters.js';
import ServiceAvatar from '../components/common/ServiceAvatar.jsx';
import StatusLabel from '../components/common/StatusLabel.jsx';
import LoadingState from '../components/common/LoadingState.jsx';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function Calendar() {
  const { settings } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [currentMonth, setCurrentMonth] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [subscriptions, setSubscriptions] = useState([]);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    try {
      const [subs, pays] = await Promise.all([getSubscriptions(), getPayments()]);
      setSubscriptions(subs);
      setPayments(pays);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const calendarDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(currentMonth));
    const end = endOfWeek(endOfMonth(currentMonth));
    return eachDayOfInterval({ start, end });
  }, [currentMonth]);

  const dueByDate = useMemo(() => {
    const map = {};
    for (const sub of subscriptions) {
      if (sub.status !== 'active' || !sub.next_payment_date) continue;
      if (!map[sub.next_payment_date]) map[sub.next_payment_date] = [];
      map[sub.next_payment_date].push(sub);
    }
    return map;
  }, [subscriptions]);

  const paidByDate = useMemo(() => {
    const map = {};
    for (const pay of payments) {
      if (!pay.payment_date) continue;
      if (!map[pay.payment_date]) map[pay.payment_date] = [];
      map[pay.payment_date].push(pay);
    }
    return map;
  }, [payments]);

  const selectedDue = dueByDate[selectedDate] || [];
  const selectedPaid = paidByDate[selectedDate] || [];

  if (loading) {
    return <LoadingState rows={5} />;
  }

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
      {/* Calendar grid */}
      <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 xl:col-span-2 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            {format(currentMonth, 'MMMM yyyy')}
          </h2>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                setCurrentMonth(now);
                setSelectedDate(format(now, 'yyyy-MM-dd'));
              }}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Today
            </button>
            <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setCurrentMonth((m) => subMonths(m, 1))}
                className="flex h-8 w-8 items-center justify-center text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800 rounded-l-lg"
                aria-label="Previous month"
              >
                <i className="bi bi-chevron-left text-xs" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setCurrentMonth((m) => addMonths(m, 1))}
                className="flex h-8 w-8 items-center justify-center text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800 rounded-r-lg border-l border-slate-200 dark:border-slate-700"
                aria-label="Next month"
              >
                <i className="bi bi-chevron-right text-xs" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/70 text-center text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          {WEEKDAYS.map((day) => (
            <div key={day} className="py-2.5">
              {day}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-slate-800">
          {calendarDays.map((day) => {
            const iso = format(day, 'yyyy-MM-dd');
            const inMonth = isSameMonth(day, currentMonth);
            const selected = iso === selectedDate;
            const today = isToday(day);
            const dueList = dueByDate[iso] || [];
            const paidList = paidByDate[iso] || [];

            return (
              <button
                key={iso}
                type="button"
                onClick={() => setSelectedDate(iso)}
                className={`min-h-[84px] sm:min-h-[100px] p-1.5 sm:p-2 text-left align-top flex flex-col transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 ${
                  selected
                    ? 'bg-blue-50/80 dark:bg-blue-950/35'
                    : inMonth
                      ? 'bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800/50'
                      : 'bg-slate-50/50 text-slate-400 dark:bg-slate-950/50 dark:text-slate-600'
                }`}
                aria-label={`${format(day, 'd MMMM yyyy')}${dueList.length ? `, ${dueList.length} due` : ''}${paidList.length ? `, ${paidList.length} paid` : ''}`}
              >
                <div className="flex w-full items-center justify-between">
                  <span
                    className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium tabular-nums ${
                      today
                        ? 'bg-blue-600 text-white'
                        : inMonth
                          ? 'text-slate-800 dark:text-slate-200'
                          : 'text-slate-400 dark:text-slate-600'
                    }`}
                  >
                    {format(day, 'd')}
                  </span>
                  {paidList.length > 0 && (
                    <i
                      className="bi bi-check-circle-fill text-[10px] text-emerald-600 dark:text-emerald-400"
                      title="Recorded payment"
                      aria-hidden="true"
                    />
                  )}
                </div>

                <div className="mt-1 space-y-0.5 w-full overflow-hidden">
                  {dueList.slice(0, 2).map((sub) => (
                    <div
                      key={sub.id}
                      className="truncate rounded bg-blue-50 px-1 py-0.5 text-[10px] sm:text-[11px] font-medium text-blue-700 dark:bg-blue-950/70 dark:text-blue-300"
                    >
                      {sub.name}
                    </div>
                  ))}
                  {dueList.length > 2 && (
                    <div className="px-1 text-[10px] text-slate-500 dark:text-slate-400">
                      +{dueList.length - 2} more
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-5 border-t border-slate-100 px-5 py-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-blue-100 border border-blue-300 dark:bg-blue-950 dark:border-blue-700" aria-hidden="true" />
            Scheduled renewal
          </span>
          <span className="inline-flex items-center gap-1.5">
            <i className="bi bi-check-circle-fill text-[11px] text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            Recorded payment
          </span>
        </div>
      </section>

      {/* Selected date detail panel */}
      <aside className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 flex flex-col">
        <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            {formatDate(selectedDate, settings?.date_format)}
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {selectedDue.length} scheduled · {selectedPaid.length} recorded
          </p>
        </div>

        <div className="flex-1 divide-y divide-slate-100 dark:divide-slate-800">
          {selectedDue.length === 0 && selectedPaid.length === 0 ? (
            <div className="px-5 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              No scheduled renewals or recorded payments on this date.
            </div>
          ) : (
            <>
              {selectedDue.length > 0 && (
                <div className="p-4 space-y-2.5">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Scheduled renewals
                  </p>
                  {selectedDue.map((sub) => (
                    <button
                      key={`due-${sub.id}`}
                      type="button"
                      onClick={() => navigate(`/subscriptions/${sub.id}`)}
                      className="flex w-full items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 text-left hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60 transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ServiceAvatar name={sub.name} logo={sub.logo} color={sub.category_color} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                            {sub.name}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {sub.category_name}
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums shrink-0">
                        {formatCurrency(sub.amount, sub.currency)}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {selectedPaid.length > 0 && (
                <div className="p-4 space-y-2.5">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Recorded payments
                  </p>
                  {selectedPaid.map((pay) => (
                    <div
                      key={`paid-${pay.id}`}
                      className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-800"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                          {pay.subscription_name}
                        </p>
                        <div className="mt-0.5 flex items-center gap-2">
                          <StatusLabel status={pay.status} type="payment" />
                          <span className="text-xs text-slate-400">· {pay.payment_method}</span>
                        </div>
                      </div>
                      <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                        {formatCurrency(pay.amount, pay.currency)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
