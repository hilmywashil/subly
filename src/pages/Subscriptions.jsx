import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useToast } from '../contexts/ToastContext.jsx';
import {
  getSubscriptions,
  createSubscription,
  updateSubscription,
  deleteSubscription,
} from '../services/subscriptions.js';
import { getCategories } from '../services/payments.js';
import { SUBSCRIPTION_STATUSES } from '../utils/constants.js';
import { formatCurrency, formatDate, getBillingCycleLabel } from '../utils/formatters.js';
import ServiceAvatar from '../components/common/ServiceAvatar.jsx';
import StatusLabel from '../components/common/StatusLabel.jsx';
import EmptyState from '../components/common/EmptyState.jsx';
import LoadingState from '../components/common/LoadingState.jsx';
import ConfirmDialog from '../components/common/ConfirmDialog.jsx';
import SubscriptionFormModal from '../components/subscriptions/SubscriptionFormModal.jsx';

export default function Subscriptions() {
  const { settings } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState('list');

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortBy, setSortBy] = useState('next_payment_date');
  const [sortOrder, setSortOrder] = useState('asc');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingSub, setEditingSub] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const [subs, cats] = await Promise.all([
        getSubscriptions({
          search: search.trim() || undefined,
          category_id: categoryFilter || undefined,
          status: statusFilter || undefined,
          sort: sortBy,
          order: sortOrder,
        }),
        getCategories(),
      ]);
      setItems(subs);
      setCategories(cats);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [search, categoryFilter, statusFilter, sortBy, sortOrder, toast]);

  useEffect(() => {
    const timer = window.setTimeout(fetchData, 150);
    return () => window.clearTimeout(timer);
  }, [fetchData]);

  const handleSave = async (payload) => {
    if (editingSub) {
      await updateSubscription(editingSub.id, payload);
      toast.success(`Updated ${payload.name}`);
    } else {
      await createSubscription(payload);
      toast.success(`Added ${payload.name}`);
    }
    setEditingSub(null);
    await fetchData();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteSubscription(deleteTarget.id);
      toast.success(`Deleted ${deleteTarget.name}`);
      setDeleteTarget(null);
      await fetchData();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[210px] max-w-sm">
            <i className="bi bi-search pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search subscriptions..."
              aria-label="Search subscriptions"
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="">All categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={String(cat.id)}>
                {cat.name}
              </option>
            ))}
            <option value="uncategorized">Uncategorized</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="">All statuses</option>
            {SUBSCRIPTION_STATUSES.map((st) => (
              <option key={st.value} value={st.value}>
                {st.label}
              </option>
            ))}
          </select>

          <select
            value={`${sortBy}:${sortOrder}`}
            onChange={(e) => {
              const [field, ord] = e.target.value.split(':');
              setSortBy(field);
              setSortOrder(ord);
            }}
            aria-label="Sort subscriptions"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="next_payment_date:asc">Due soonest</option>
            <option value="name:asc">Name (A–Z)</option>
            <option value="amount:desc">Price (High to low)</option>
            <option value="amount:asc">Price (Low to high)</option>
          </select>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center rounded-lg border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`flex h-7 w-8 items-center justify-center rounded-md text-sm transition-colors ${
                viewMode === 'list'
                  ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100'
                  : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
              }`}
              aria-label="List view"
              aria-pressed={viewMode === 'list'}
            >
              <i className="bi bi-list-ul" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`flex h-7 w-8 items-center justify-center rounded-md text-sm transition-colors ${
                viewMode === 'grid'
                  ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100'
                  : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
              }`}
              aria-label="Grid view"
              aria-pressed={viewMode === 'grid'}
            >
              <i className="bi bi-grid" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setEditingSub(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
          >
            <i className="bi bi-plus-lg text-xs" aria-hidden="true" />
            <span>Add Subscription</span>
          </button>
        </div>
      </div>

      {loading ? (
        <LoadingState rows={5} />
      ) : items.length === 0 ? (
        <EmptyState
          icon="bi-layers"
          title={search || categoryFilter || statusFilter ? 'No matching subscriptions' : 'No subscriptions recorded'}
          description={
            search || categoryFilter || statusFilter
              ? 'Try clearing your search or changing the active filters.'
              : 'Track streaming apps, cloud storage, software licenses, domains, and more.'
          }
          actionLabel={!search && !categoryFilter && !statusFilter ? 'Add Subscription' : undefined}
          onAction={() => {
            setEditingSub(null);
            setModalOpen(true);
          }}
        />
      ) : viewMode === 'list' ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                  <th className="px-5 py-3">Service</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Billing</th>
                  <th className="px-4 py-3">Next payment</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {items.map((sub) => (
                  <tr
                    key={sub.id}
                    className="group hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="px-5 py-3.5">
                      <button
                        type="button"
                        onClick={() => navigate(`/subscriptions/${sub.id}`)}
                        className="flex items-center gap-3 text-left focus-visible:outline-none"
                      >
                        <ServiceAvatar name={sub.name} logo={sub.logo} color={sub.category_color} size="sm" />
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900 group-hover:text-blue-600 dark:text-slate-100 dark:group-hover:text-blue-400 transition-colors">
                            {sub.name}
                          </p>
                          {sub.description && (
                            <p className="max-w-[200px] truncate text-xs text-slate-500 dark:text-slate-400">
                              {sub.description}
                            </p>
                          )}
                        </div>
                      </button>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300">
                      {sub.category_name}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {getBillingCycleLabel(sub.billing_cycle, sub.custom_interval)}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                      {formatDate(sub.next_payment_date, settings?.date_format)}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusLabel status={sub.status} />
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-medium text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                      {formatCurrency(sub.amount, sub.currency)}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => navigate(`/subscriptions/${sub.id}`)}
                          className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                          aria-label={`View ${sub.name}`}
                          title="View details"
                        >
                          <i className="bi bi-arrow-up-right text-sm" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSub(sub);
                            setModalOpen(true);
                          }}
                          className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                          aria-label={`Edit ${sub.name}`}
                          title="Edit"
                        >
                          <i className="bi bi-pencil text-xs" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(sub)}
                          className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                          aria-label={`Delete ${sub.name}`}
                          title="Delete"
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
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((sub) => (
            <div
              key={sub.id}
              className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-start justify-between gap-3">
                <button
                  type="button"
                  onClick={() => navigate(`/subscriptions/${sub.id}`)}
                  className="flex items-center gap-3 text-left min-w-0"
                >
                  <ServiceAvatar name={sub.name} logo={sub.logo} color={sub.category_color} size="md" />
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold text-slate-900 hover:text-blue-600 dark:text-slate-100 dark:hover:text-blue-400">
                      {sub.name}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {sub.category_name} · {getBillingCycleLabel(sub.billing_cycle, sub.custom_interval)}
                    </p>
                  </div>
                </button>
                <StatusLabel status={sub.status} />
              </div>

              <div className="mt-5 flex items-baseline justify-between gap-2">
                <span className="font-mono text-lg font-semibold text-slate-900 dark:text-white tabular-nums">
                  {formatCurrency(sub.amount, sub.currency)}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  Due {formatDate(sub.next_payment_date, settings?.date_format)}
                </span>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => navigate(`/subscriptions/${sub.id}`)}
                  className="text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400"
                >
                  View details
                </button>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingSub(sub);
                      setModalOpen(true);
                    }}
                    className="rounded-md px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                    aria-label={`Edit ${sub.name}`}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(sub)}
                    className="rounded-md px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50"
                    aria-label={`Delete ${sub.name}`}
                  >
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <SubscriptionFormModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingSub(null);
        }}
        onSubmit={handleSave}
        categories={categories}
        initialData={editingSub}
        defaultCurrency={settings?.default_currency || 'IDR'}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete subscription"
        message={`Delete "${deleteTarget?.name}" and all of its associated payment records? This action cannot be undone.`}
        confirmLabel="Delete"
        loading={deleting}
      />
    </div>
  );
}
