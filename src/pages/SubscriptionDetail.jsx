import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useToast } from '../contexts/ToastContext.jsx';
import {
  getSubscriptionDetail,
  updateSubscription,
  deleteSubscription,
} from '../services/subscriptions.js';
import { getCategories, createPayment, deletePayment } from '../services/payments.js';
import { formatCurrency, formatDate, getBillingCycleLabel } from '../utils/formatters.js';
import ServiceAvatar from '../components/common/ServiceAvatar.jsx';
import StatusLabel from '../components/common/StatusLabel.jsx';
import LoadingState from '../components/common/LoadingState.jsx';
import ConfirmDialog from '../components/common/ConfirmDialog.jsx';
import SubscriptionFormModal from '../components/subscriptions/SubscriptionFormModal.jsx';
import RecordPaymentModal from '../components/subscriptions/RecordPaymentModal.jsx';

export default function SubscriptionDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { settings } = useAuth();
  const { toast } = useToast();

  const [sub, setSub] = useState(null);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [paymentToDelete, setPaymentToDelete] = useState(null);

  const loadDetail = useCallback(async () => {
    try {
      const [detail, cats] = await Promise.all([
        getSubscriptionDetail(id),
        getCategories(),
      ]);
      setSub(detail);
      setCategories(cats);
      setNotFound(false);
    } catch (err) {
      if (err.status === 404) {
        setNotFound(true);
      } else {
        toast.error(err.message);
      }
    } finally {
      setLoading(false);
    }
  }, [id, toast]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleUpdate = async (payload) => {
    await updateSubscription(sub.id, payload);
    toast.success(`Updated ${payload.name}`);
    await loadDetail();
  };

  const handleRecordPayment = async (payload) => {
    await createPayment(payload);
    toast.success('Payment recorded in history');
    await loadDetail();
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await deleteSubscription(sub.id);
      toast.success(`Deleted ${sub.name}`);
      navigate('/subscriptions');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeleting(false);
    }
  };

  const handleDeletePayment = async () => {
    if (!paymentToDelete) return;
    try {
      await deletePayment(paymentToDelete.id);
      toast.success('Payment record removed');
      setPaymentToDelete(null);
      await loadDetail();
    } catch (err) {
      toast.error(err.message);
    }
  };

  if (loading) {
    return <LoadingState rows={4} />;
  }

  if (notFound || !sub) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Subscription not found</p>
        <Link
          to="/subscriptions"
          className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400"
        >
          <i className="bi bi-arrow-left" aria-hidden="true" />
          Back to My Subscriptions
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/subscriptions"
          className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
        >
          <i className="bi bi-arrow-left text-xs" aria-hidden="true" />
          <span>Back to subscriptions</span>
        </Link>
      </div>

      {/* Main header card */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4 min-w-0">
            <ServiceAvatar name={sub.name} logo={sub.logo} color={sub.category_color} size="lg" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  {sub.name}
                </h2>
                <StatusLabel status={sub.status} />
              </div>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {sub.category_name} · {getBillingCycleLabel(sub.billing_cycle, sub.custom_interval)}
              </p>
              {sub.description && (
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                  {sub.description}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPayOpen(true)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
            >
              <i className="bi bi-check2-circle" aria-hidden="true" />
              <span>Mark as Paid</span>
            </button>
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 transition-colors"
            >
              <i className="bi bi-pencil text-xs" aria-hidden="true" />
              <span>Edit</span>
            </button>
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-rose-200 bg-white px-3.5 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50 dark:border-rose-900/60 dark:bg-slate-900 dark:text-rose-400 dark:hover:bg-rose-950/40 transition-colors"
            >
              <i className="bi bi-trash text-xs" aria-hidden="true" />
              <span>Delete</span>
            </button>
          </div>
        </div>

        <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-slate-100 pt-5 dark:border-slate-800 sm:grid-cols-4">
          <div>
            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Price per cycle</dt>
            <dd className="mt-1 font-mono text-lg font-semibold text-slate-900 dark:text-white tabular-nums">
              {formatCurrency(sub.amount, sub.currency)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Monthly equivalent</dt>
            <dd className="mt-1 font-mono text-lg font-semibold text-slate-900 dark:text-white tabular-nums">
              {formatCurrency(sub.monthly_equivalent, sub.currency)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Next payment</dt>
            <dd className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100 tabular-nums">
              {formatDate(sub.next_payment_date, settings?.date_format)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Payment method</dt>
            <dd className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
              {sub.payment_method}
            </dd>
          </div>
        </dl>

        <dl className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 dark:border-slate-800 sm:grid-cols-3">
          <div>
            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Start date</dt>
            <dd className="mt-1 text-sm text-slate-800 dark:text-slate-200 tabular-nums">
              {formatDate(sub.start_date, settings?.date_format)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Estimated yearly cost</dt>
            <dd className="mt-1 font-mono text-sm text-slate-800 dark:text-slate-200 tabular-nums">
              {formatCurrency(sub.yearly_equivalent, sub.currency)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Notes</dt>
            <dd className="mt-1 text-sm text-slate-700 dark:text-slate-300">
              {sub.notes || '—'}
            </dd>
          </div>
        </dl>
      </div>

      {/* Payment history for this subscription */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Payment History
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Confirmed payments logged for {sub.name}
            </p>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {sub.payments?.length || 0} records
          </span>
        </div>

        {(sub.payments || []).length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No payments recorded yet. Click &ldquo;Mark as Paid&rdquo; when you complete a payment.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                  <th className="px-6 py-3">Date</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Notes</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-6 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {sub.payments.map((pay) => (
                  <tr key={pay.id}>
                    <td className="px-6 py-3 text-slate-800 dark:text-slate-200 tabular-nums whitespace-nowrap">
                      {formatDate(pay.payment_date, settings?.date_format)}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {pay.payment_method}
                    </td>
                    <td className="px-4 py-3">
                      <StatusLabel status={pay.status} type="payment" />
                    </td>
                    <td className="px-4 py-3 text-slate-500 dark:text-slate-400">
                      {pay.notes || '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-medium text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                      {formatCurrency(pay.amount, pay.currency)}
                    </td>
                    <td className="px-6 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setPaymentToDelete(pay)}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                        aria-label="Delete payment record"
                      >
                        <i className="bi bi-trash text-xs" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <SubscriptionFormModal
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        onSubmit={handleUpdate}
        categories={categories}
        initialData={sub}
        defaultCurrency={sub.currency}
      />

      <RecordPaymentModal
        isOpen={payOpen}
        onClose={() => setPayOpen(false)}
        onSubmit={handleRecordPayment}
        presetSubscription={sub}
      />

      <ConfirmDialog
        isOpen={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        title="Delete subscription"
        message={`Delete "${sub.name}" and its entire payment history? This cannot be undone.`}
        confirmLabel="Delete"
        loading={deleting}
      />

      <ConfirmDialog
        isOpen={Boolean(paymentToDelete)}
        onClose={() => setPaymentToDelete(null)}
        onConfirm={handleDeletePayment}
        title="Delete payment record"
        message="Remove this payment entry from history? This does not alter the subscription's next payment date."
        confirmLabel="Remove"
      />
    </div>
  );
}
