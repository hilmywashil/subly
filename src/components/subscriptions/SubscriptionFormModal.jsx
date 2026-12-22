import { useState, useEffect } from 'react';
import Modal from '../common/Modal.jsx';
import {
  CURRENCIES,
  BILLING_CYCLES,
  SUBSCRIPTION_STATUSES,
  PAYMENT_METHODS,
  CATEGORY_ICONS,
  SERVICE_TEMPLATES,
} from '../../utils/constants.js';
import { normalizeMonthlyAmount, normalizeYearlyAmount, advanceBillingDate } from '../../utils/calculations.js';
import { formatCurrency, getTodayIso } from '../../utils/formatters.js';

const EMPTY_CATEGORIES = [];

export default function SubscriptionFormModal({
  isOpen,
  onClose,
  onSubmit,
  categories = EMPTY_CATEGORIES,
  initialData = null,
  defaultCurrency = 'IDR',
}) {
  const isEditing = Boolean(initialData?.id);
  const [form, setForm] = useState({
    name: '',
    description: '',
    logo: 'bi-grid',
    category_id: '',
    amount: '',
    currency: defaultCurrency,
    billing_cycle: 'monthly',
    custom_interval: '30',
    start_date: getTodayIso(),
    next_payment_date: advanceBillingDate(getTodayIso(), 'monthly') || getTodayIso(),
    payment_method: 'Credit Card',
    status: 'active',
    notes: '',
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const editId = initialData?.id ?? null;
  const firstCatId = categories[0]?.id ?? null;

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    if (initialData) {
      setForm({
        name: initialData.name || '',
        description: initialData.description || '',
        logo: initialData.logo || 'bi-grid',
        category_id: initialData.category_id ? String(initialData.category_id) : '',
        amount: initialData.amount !== undefined ? String(initialData.amount) : '',
        currency: initialData.currency || defaultCurrency,
        billing_cycle: initialData.billing_cycle || 'monthly',
        custom_interval: initialData.custom_interval ? String(initialData.custom_interval) : '30',
        start_date: initialData.start_date || getTodayIso(),
        next_payment_date: initialData.next_payment_date || getTodayIso(),
        payment_method: initialData.payment_method || 'Credit Card',
        status: initialData.status || 'active',
        notes: initialData.notes || '',
      });
    } else {
      const today = getTodayIso();
      setForm({
        name: '',
        description: '',
        logo: 'bi-grid',
        category_id: firstCatId ? String(firstCatId) : '',
        amount: '',
        currency: defaultCurrency,
        billing_cycle: 'monthly',
        custom_interval: '30',
        start_date: today,
        next_payment_date: advanceBillingDate(today, 'monthly') || today,
        payment_method: 'Credit Card',
        status: 'active',
        notes: '',
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, editId, defaultCurrency, firstCatId]);

  const applyTemplate = (templateName) => {
    const tpl = SERVICE_TEMPLATES.find((t) => t.name === templateName);
    if (!tpl) return;
    const matchedCat = categories.find((c) => c.name.toLowerCase() === tpl.categoryName.toLowerCase());
    const today = getTodayIso();
    setForm((prev) => ({
      ...prev,
      name: tpl.name,
      description: tpl.description,
      logo: tpl.logo,
      amount: String(tpl.amount),
      currency: tpl.currency,
      billing_cycle: tpl.billing_cycle,
      category_id: matchedCat ? String(matchedCat.id) : prev.category_id,
      next_payment_date: advanceBillingDate(today, tpl.billing_cycle) || today,
    }));
  };

  const handleCycleChange = (nextCycle) => {
    setForm((prev) => ({
      ...prev,
      billing_cycle: nextCycle,
      next_payment_date: isEditing
        ? prev.next_payment_date
        : advanceBillingDate(prev.start_date, nextCycle, prev.custom_interval) || prev.next_payment_date,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const amountNum = Number(form.amount);
    if (!form.name.trim()) {
      setError('Service name is required.');
      return;
    }
    if (!form.amount || !Number.isFinite(amountNum) || amountNum < 0) {
      setError('Please enter a valid non-negative price.');
      return;
    }
    if (!form.start_date || !form.next_payment_date) {
      setError('Start date and next payment date are required.');
      return;
    }

    setSaving(true);
    try {
      await onSubmit({
        ...form,
        name: form.name.trim(),
        description: form.description.trim(),
        notes: form.notes.trim(),
        amount: amountNum,
        category_id: form.category_id ? Number(form.category_id) : null,
        custom_interval: form.billing_cycle === 'custom' ? Math.max(1, Number.parseInt(form.custom_interval, 10) || 30) : null,
      });
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const numericAmount = Number(form.amount);
  const showEstimate = Number.isFinite(numericAmount) && numericAmount > 0;
  const monthlyEst = normalizeMonthlyAmount(numericAmount, form.billing_cycle, form.custom_interval);
  const yearlyEst = normalizeYearlyAmount(numericAmount, form.billing_cycle, form.custom_interval);

  return (
    <Modal
      isOpen={isOpen}
      onClose={saving ? undefined : onClose}
      title={isEditing ? `Edit ${initialData.name}` : 'Add Subscription'}
      subtitle={isEditing ? 'Update subscription details without altering past payment logs.' : 'Record any digital service, plan, domain, or recurring bill.'}
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {!isEditing && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3 dark:border-slate-800 dark:bg-slate-950/60">
            <label htmlFor="sub-template" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Quick fill from common service (optional)
            </label>
            <select
              id="sub-template"
              defaultValue=""
              onChange={(e) => {
                applyTemplate(e.target.value);
                e.target.value = '';
              }}
              className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="">Choose a template or enter custom details below...</option>
              {SERVICE_TEMPLATES.map((tpl) => (
                <option key={tpl.name} value={tpl.name}>
                  {tpl.name} — {formatCurrency(tpl.amount, tpl.currency)} / {tpl.billing_cycle.replace('_', '-')}
                </option>
              ))}
            </select>
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300" role="alert">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="sub-name" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Service name
            </label>
            <input
              id="sub-name"
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="e.g. Netflix, Cloud VPS, Notion"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="sub-category" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Category
            </label>
            <select
              id="sub-category"
              value={form.category_id}
              onChange={(e) => setForm((p) => ({ ...p, category_id: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="">Uncategorized</option>
              {categories.map((cat) => (
                <option key={cat.id} value={String(cat.id)}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="sub-desc" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
            Description
          </label>
          <input
            id="sub-desc"
            type="text"
            value={form.description}
            onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
            placeholder="Plan tier or short note (optional)"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="sub-amount" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Price
            </label>
            <input
              id="sub-amount"
              type="number"
              step="any"
              min="0"
              required
              value={form.amount}
              onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))}
              placeholder="0"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="sub-currency" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Currency
            </label>
            <select
              id="sub-currency"
              value={form.currency}
              onChange={(e) => setForm((p) => ({ ...p, currency: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              {CURRENCIES.map((cur) => (
                <option key={cur.code} value={cur.code}>
                  {cur.code} ({cur.symbol})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="sub-cycle" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Billing cycle
            </label>
            <select
              id="sub-cycle"
              value={form.billing_cycle}
              onChange={(e) => handleCycleChange(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              {BILLING_CYCLES.map((cycle) => (
                <option key={cycle.value} value={cycle.value}>
                  {cycle.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {form.billing_cycle === 'custom' && (
          <div>
            <label htmlFor="sub-interval" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Custom interval (days)
            </label>
            <input
              id="sub-interval"
              type="number"
              min="1"
              step="1"
              value={form.custom_interval}
              onChange={(e) => setForm((p) => ({ ...p, custom_interval: e.target.value }))}
              className="w-40 rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        )}

        {showEstimate && (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1 border-y border-slate-100 py-2.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <span>
              Est. monthly:{' '}
              <strong className="font-mono font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                {formatCurrency(monthlyEst, form.currency)}
              </strong>
            </span>
            <span>
              Est. yearly:{' '}
              <strong className="font-mono font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                {formatCurrency(yearlyEst, form.currency)}
              </strong>
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="sub-start" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Start date
            </label>
            <input
              id="sub-start"
              type="date"
              required
              value={form.start_date}
              onChange={(e) => setForm((p) => ({ ...p, start_date: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="sub-next" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Next payment date
            </label>
            <input
              id="sub-next"
              type="date"
              required
              value={form.next_payment_date}
              onChange={(e) => setForm((p) => ({ ...p, next_payment_date: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="sub-method" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Payment method
            </label>
            <select
              id="sub-method"
              value={form.payment_method}
              onChange={(e) => setForm((p) => ({ ...p, payment_method: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              {PAYMENT_METHODS.map((method) => (
                <option key={method} value={method}>
                  {method}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="sub-status" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Status
            </label>
            <select
              id="sub-status"
              value={form.status}
              onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              {SUBSCRIPTION_STATUSES.map((st) => (
                <option key={st.value} value={st.value}>
                  {st.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
            Service icon
          </span>
          <div className="flex flex-wrap gap-1.5">
            {CATEGORY_ICONS.slice(0, 12).map((icon) => (
              <button
                key={icon}
                type="button"
                onClick={() => setForm((p) => ({ ...p, logo: icon }))}
                className={`flex h-9 w-9 items-center justify-center rounded-lg border text-sm transition-colors ${
                  form.logo === icon
                    ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-300'
                    : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800'
                }`}
                aria-label={`Select icon ${icon.replace('bi-', '')}`}
              >
                <i className={`bi ${icon}`} aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="sub-notes" className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
            Notes
          </label>
          <textarea
            id="sub-notes"
            rows={2}
            value={form.notes}
            onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
            placeholder="Renewal reminders, account email, cancellation terms..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>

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
            {saving ? 'Saving...' : isEditing ? 'Save changes' : 'Add subscription'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
