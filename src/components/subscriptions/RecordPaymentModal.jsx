import { useState, useEffect } from 'react';
import Modal from '../common/Modal.jsx';
import { CURRENCIES, PAYMENT_METHODS, PAYMENT_STATUSES } from '../../utils/constants.js';
import { getTodayIso } from '../../utils/formatters.js';

const EMPTY_SUBSCRIPTIONS = [];

export default function RecordPaymentModal({
  isOpen,
  onClose,
  onSubmit,
  subscriptions = EMPTY_SUBSCRIPTIONS,
  presetSubscription = null,
  editingPayment = null,
}) {
  const isEditing = Boolean(editingPayment?.id);
  const [form, setForm] = useState({
    subscription_id: '',
    amount: '',
    currency: 'IDR',
    payment_date: getTodayIso(),
    payment_method: 'Credit Card',
    status: 'paid',
    notes: '',
    advance_next_date: true,
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const editId = editingPayment?.id ?? null;
  const presetId = presetSubscription?.id ?? null;
  const firstSubId = subscriptions[0]?.id ?? null;

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    if (editingPayment) {
      setForm({
        subscription_id: String(editingPayment.subscription_id),
        amount: String(editingPayment.amount),
        currency: editingPayment.currency || 'IDR',
        payment_date: editingPayment.payment_date || getTodayIso(),
        payment_method: editingPayment.payment_method || 'Credit Card',
        status: editingPayment.status || 'paid',
        notes: editingPayment.notes || '',
        advance_next_date: false,
      });
    } else if (presetSubscription) {
      setForm({
        subscription_id: String(presetSubscription.id),
        amount: String(presetSubscription.amount),
        currency: presetSubscription.currency || 'IDR',
        payment_date: getTodayIso(),
        payment_method: presetSubscription.payment_method || 'Credit Card',
        status: 'paid',
        notes: '',
        advance_next_date: true,
      });
    } else {
      const first = subscriptions[0];
      setForm({
        subscription_id: first ? String(first.id) : '',
        amount: first ? String(first.amount) : '',
        currency: first?.currency || 'IDR',
        payment_date: getTodayIso(),
        payment_method: first?.payment_method || 'Credit Card',
        status: 'paid',
        notes: '',
        advance_next_date: true,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, editId, presetId, firstSubId]);

  const handleSelectSubscription = (subId) => {
    const match = subscriptions.find((s) => String(s.id) === subId);
    setForm((prev) => ({
      ...prev,
      subscription_id: subId,
      amount: match ? String(match.amount) : prev.amount,
      currency: match ? match.currency : prev.currency,
      payment_method: match ? match.payment_method : prev.payment_method,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.subscription_id) {
      setError('Please select a subscription.');
      return;
    }
    const amt = Number(form.amount);
    if (!Number.isFinite(amt) || amt < 0) {
      setError('Please enter a valid payment amount.');
      return;
    }
    setSaving(true);
    try {
      await onSubmit({
        ...form,
        subscription_id: Number(form.subscription_id),
        amount: amt,
      });
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={saving ? undefined : onClose}
      title={isEditing ? 'Edit Payment Record' : presetSubscription ? `Mark ${presetSubscription.name} as Paid` : 'Record Payment'}
      subtitle="Payments are only added to your history when you explicitly confirm them."
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300" role="alert">
            {error}
          </div>
        )}

        {!presetSubscription && !isEditing && (
          <div>
            <label htmlFor="pay-sub" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Subscription
            </label>
            <select
              id="pay-sub"
              value={form.subscription_id}
              onChange={(e) => handleSelectSubscription(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              {subscriptions.map((sub) => (
                <option key={sub.id} value={String(sub.id)}>
                  {sub.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="pay-amount" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Amount
            </label>
            <input
              id="pay-amount"
              type="number"
              step="any"
              min="0"
              required
              value={form.amount}
              onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="pay-currency" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Currency
            </label>
            <select
              id="pay-currency"
              value={form.currency}
              onChange={(e) => setForm((p) => ({ ...p, currency: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              {CURRENCIES.map((cur) => (
                <option key={cur.code} value={cur.code}>
                  {cur.code}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="pay-date" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Payment date
            </label>
            <input
              id="pay-date"
              type="date"
              required
              value={form.payment_date}
              onChange={(e) => setForm((p) => ({ ...p, payment_date: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="pay-status" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Status
            </label>
            <select
              id="pay-status"
              value={form.status}
              onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              {PAYMENT_STATUSES.map((st) => (
                <option key={st.value} value={st.value}>
                  {st.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="pay-method" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
            Payment method
          </label>
          <select
            id="pay-method"
            value={form.payment_method}
            onChange={(e) => setForm((p) => ({ ...p, payment_method: e.target.value }))}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="pay-notes" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
            Notes
          </label>
          <textarea
            id="pay-notes"
            rows={2}
            value={form.notes}
            onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
            placeholder="Invoice number or reference (optional)"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>

        {!isEditing && form.status === 'paid' && (
          <label className="flex items-start gap-2.5 text-sm text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={form.advance_next_date}
              onChange={(e) => setForm((p) => ({ ...p, advance_next_date: e.target.checked }))}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            <span>Advance the subscription&apos;s next payment date by its billing cycle</span>
          </label>
        )}

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="whitespace-nowrap rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="whitespace-nowrap rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60 transition-colors"
          >
            {saving ? 'Saving...' : isEditing ? 'Save changes' : 'Confirm payment'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
