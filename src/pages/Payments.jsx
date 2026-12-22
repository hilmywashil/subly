import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useToast } from '../contexts/ToastContext.jsx';
import {
  getPayments,
  createPayment,
  updatePayment,
  deletePayment,
  downloadCsvExport,
} from '../services/payments.js';
import { getSubscriptions } from '../services/subscriptions.js';
import { PAYMENT_STATUSES } from '../utils/constants.js';
import { formatCurrency, formatDate } from '../utils/formatters.js';
import StatusLabel from '../components/common/StatusLabel.jsx';
import EmptyState from '../components/common/EmptyState.jsx';
import LoadingState from '../components/common/LoadingState.jsx';
import ConfirmDialog from '../components/common/ConfirmDialog.jsx';
import RecordPaymentModal from '../components/subscriptions/RecordPaymentModal.jsx';

export default function Payments() {
  const { settings } = useAuth();
  const { toast } = useToast();

  const [payments, setPayments] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [subFilter, setSubFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState('payment_date');
  const [sortOrder, setSortOrder] = useState('desc');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPayment, setEditingPayment] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const [pays, subs] = await Promise.all([
        getPayments({
          search: search.trim() || undefined,
          subscription_id: subFilter || undefined,
          status: statusFilter || undefined,
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
          sort: sortBy,
          order: sortOrder,
        }),
        getSubscriptions(),
      ]);
      setPayments(pays);
      setSubscriptions(subs);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [search, subFilter, statusFilter, dateFrom, dateTo, sortBy, sortOrder, toast]);

  useEffect(() => {
    const timer = window.setTimeout(fetchData, 150);
    return () => window.clearTimeout(timer);
  }, [fetchData]);

  const handleSave = async (payload) => {
    if (editingPayment) {
      await updatePayment(editingPayment.id, payload);
      toast.success('Payment record updated');
    } else {
      await createPayment(payload);
      toast.success('Payment recorded');
    }
    setEditingPayment(null);
    await fetchData();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deletePayment(deleteTarget.id);
      toast.success('Payment record deleted');
      setDeleteTarget(null);
      await fetchData();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeleting(false);
    }
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      await downloadCsvExport('payments');
      toast.success('Exported payments CSV');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setExporting(false);
    }
  };

  const hasActiveFilters = Boolean(search.trim() || subFilter || statusFilter || dateFrom || dateTo || sortBy !== 'payment_date' || sortOrder !== 'desc');

  const clearFilters = () => {
    setSearch('');
    setSubFilter('');
    setStatusFilter('');
    setDateFrom('');
    setDateTo('');
    setSortBy('payment_date');
    setSortOrder('desc');
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="space-y-3">
        {/* Row 1: Search & primary actions */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <i className="bi bi-search pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search service, method, or notes..."
              aria-label="Search payment history"
              className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={exporting || payments.length === 0}
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors"
            >
              <i className="bi bi-download text-xs" aria-hidden="true" />
              <span>{exporting ? 'Exporting...' : 'Export CSV'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (subscriptions.length === 0) {
                  toast.info('Add a subscription first before recording a payment.');
                  return;
                }
                setEditingPayment(null);
                setModalOpen(true);
              }}
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
            >
              <i className="bi bi-plus-lg text-xs" aria-hidden="true" />
              <span>Record Payment</span>
            </button>
          </div>
        </div>

        {/* Row 2: Filters & sort strip */}
        <div className="flex flex-col gap-2.5 rounded-xl border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900 lg:flex-row lg:items-center lg:justify-between">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-center">
            <select
              value={subFilter}
              onChange={(e) => setSubFilter(e.target.value)}
              aria-label="Filter by subscription"
              className="h-9 min-w-0 rounded-lg border border-slate-200 bg-slate-50/70 px-3 text-sm text-slate-700 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-200 dark:focus:bg-slate-900 lg:w-40"
            >
              <option value="">All services</option>
              {subscriptions.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.name}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
              className="h-9 min-w-0 rounded-lg border border-slate-200 bg-slate-50/70 px-3 text-sm text-slate-700 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-200 dark:focus:bg-slate-900 lg:w-36"
            >
              <option value="">All statuses</option>
              {PAYMENT_STATUSES.map((st) => (
                <option key={st.value} value={st.value}>
                  {st.label}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1.5 sm:col-span-2 lg:col-span-1">
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                aria-label="From date"
                className="h-9 min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 text-sm text-slate-700 tabular-nums focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-200 dark:focus:bg-slate-900 lg:w-[146px] lg:flex-none"
              />
              <span className="text-xs text-slate-400 select-none" aria-hidden="true">–</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                aria-label="To date"
                className="h-9 min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 text-sm text-slate-700 tabular-nums focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-200 dark:focus:bg-slate-900 lg:w-[146px] lg:flex-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2 dark:border-slate-800 lg:justify-end lg:border-t-0 lg:pt-0 shrink-0">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex h-9 items-center gap-1 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 transition-colors"
              >
                <i className="bi bi-x-circle text-xs" aria-hidden="true" />
                <span>Reset</span>
              </button>
            )}

            <select
              value={`${sortBy}:${sortOrder}`}
              onChange={(e) => {
                const [field, ord] = e.target.value.split(':');
                setSortBy(field);
                setSortOrder(ord);
              }}
              aria-label="Sort payments"
              className="h-9 rounded-lg border border-slate-200 bg-slate-50/70 px-3 text-sm text-slate-700 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-200 dark:focus:bg-slate-900"
            >
              <option value="payment_date:desc">Newest first</option>
              <option value="payment_date:asc">Oldest first</option>
              <option value="amount:desc">Amount (High to low)</option>
              <option value="amount:asc">Amount (Low to high)</option>
              <option value="subscription:asc">Service (A–Z)</option>
            </select>
          </div>
        </div>
      </div>

      {loading ? (
        <LoadingState rows={5} />
      ) : payments.length === 0 ? (
        <EmptyState
          icon="bi-receipt"
          title="No payment records yet"
          description="Payments appear here only when you manually log or confirm them."
          actionLabel={subscriptions.length > 0 ? 'Record Payment' : undefined}
          onAction={() => {
            setEditingPayment(null);
            setModalOpen(true);
          }}
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                  <th className="px-5 py-3">Service</th>
                  <th className="px-4 py-3">Payment date</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Notes</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {payments.map((pay) => (
                  <tr key={pay.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="px-5 py-3.5 font-medium text-slate-900 dark:text-slate-100">
                      {pay.subscription_name}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                      {formatDate(pay.payment_date, settings?.date_format)}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300">
                      {pay.payment_method}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusLabel status={pay.status} type="payment" />
                    </td>
                    <td className="px-4 py-3.5 max-w-[200px] truncate text-slate-500 dark:text-slate-400">
                      {pay.notes || '—'}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-medium text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                      {formatCurrency(pay.amount, pay.currency)}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPayment(pay);
                            setModalOpen(true);
                          }}
                          className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                          aria-label={`Edit payment for ${pay.subscription_name}`}
                        >
                          <i className="bi bi-pencil text-xs" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(pay)}
                          className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                          aria-label={`Delete payment for ${pay.subscription_name}`}
                        >
                          <i className="bi bi-trash text-xs" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <RecordPaymentModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingPayment(null);
        }}
        onSubmit={handleSave}
        subscriptions={subscriptions}
        editingPayment={editingPayment}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete payment record"
        message={`Remove this payment entry for "${deleteTarget?.subscription_name}"?`}
        confirmLabel="Delete"
        loading={deleting}
      />
    </div>
  );
}
