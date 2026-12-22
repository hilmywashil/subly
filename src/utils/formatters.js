import { CURRENCIES, BILLING_CYCLES, SUBSCRIPTION_STATUSES, PAYMENT_STATUSES } from './constants.js';

export function getCurrencyMeta(code) {
  return CURRENCIES.find((c) => c.code === code) || CURRENCIES[0];
}

export function formatCurrency(amount, currency = 'IDR') {
  const meta = getCurrencyMeta(currency);
  const num = Number(amount);
  const safeValue = Number.isFinite(num) ? num : 0;

  try {
    return new Intl.NumberFormat(meta.locale, {
      style: 'currency',
      currency: meta.code,
      minimumFractionDigits: meta.decimals === 0 ? 0 : (safeValue % 1 === 0 ? 0 : 2),
      maximumFractionDigits: meta.decimals,
    }).format(safeValue);
  } catch {
    return `${meta.symbol} ${safeValue.toLocaleString()}`;
  }
}

export function formatCompactCurrency(amount, currency = 'IDR') {
  const meta = getCurrencyMeta(currency);
  const num = Number(amount);
  const safeValue = Number.isFinite(num) ? num : 0;

  if (Math.abs(safeValue) >= 1_000_000) {
    return `${meta.symbol}${(safeValue / 1_000_000).toFixed(1)}M`;
  }
  if (Math.abs(safeValue) >= 1_000) {
    return `${meta.symbol}${(safeValue / 1_000).toFixed(0)}k`;
  }
  return `${meta.symbol}${Math.round(safeValue)}`;
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatDate(dateStr, format = 'DD MMM YYYY') {
  if (!dateStr) return '—';
  const clean = String(dateStr).slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (!match) return clean;
  const [, yyyy, mm, dd] = match;
  const monthIdx = Number(mm) - 1;
  const mmm = MONTH_SHORT[monthIdx] || mm;

  switch (format) {
    case 'MM/DD/YYYY':
      return `${mm}/${dd}/${yyyy}`;
    case 'DD/MM/YYYY':
      return `${dd}/${mm}/${yyyy}`;
    case 'YYYY-MM-DD':
      return `${yyyy}-${mm}-${dd}`;
    case 'DD MMM YYYY':
    default:
      return `${Number(dd)} ${mmm} ${yyyy}`;
  }
}

export function formatRelativeDue(daysUntilDue) {
  if (daysUntilDue === null || daysUntilDue === undefined) return '';
  if (daysUntilDue < 0) {
    const abs = Math.abs(daysUntilDue);
    return abs === 1 ? 'Overdue by 1 day' : `Overdue by ${abs} days`;
  }
  if (daysUntilDue === 0) return 'Due today';
  if (daysUntilDue === 1) return 'Due tomorrow';
  return `In ${daysUntilDue} days`;
}

export function getTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getBillingCycleLabel(cycle, customInterval) {
  if (cycle === 'custom' && customInterval) {
    return `Every ${customInterval} days`;
  }
  return BILLING_CYCLES.find((b) => b.value === cycle)?.label || cycle;
}

export function getSubscriptionStatusLabel(status) {
  return SUBSCRIPTION_STATUSES.find((s) => s.value === status)?.label || status;
}

export function getPaymentStatusLabel(status) {
  return PAYMENT_STATUSES.find((s) => s.value === status)?.label || status;
}

export function getStatusTextClass(status) {
  switch (status) {
    case 'active':
    case 'paid':
      return 'text-emerald-700 dark:text-emerald-400';
    case 'paused':
    case 'pending':
      return 'text-amber-700 dark:text-amber-400';
    case 'cancelled':
    case 'failed':
      return 'text-rose-700 dark:text-rose-400';
    case 'expired':
    case 'refunded':
    default:
      return 'text-slate-600 dark:text-slate-400';
  }
}

export function getStatusIcon(status) {
  switch (status) {
    case 'active':
    case 'paid':
      return 'bi-check-circle';
    case 'paused':
    case 'pending':
      return 'bi-pause-circle';
    case 'cancelled':
    case 'failed':
      return 'bi-x-circle';
    case 'expired':
      return 'bi-clock-history';
    case 'refunded':
      return 'bi-arrow-counterclockwise';
    default:
      return 'bi-circle';
  }
}

export function safeImageUrl(url) {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('/')) {
    return trimmed;
  }
  return null;
}

export function isIconClass(logo) {
  return typeof logo === 'string' && /^bi-[a-z0-9-]+$/.test(logo.trim());
}

export function formatActivityTime(isoTimestamp) {
  if (!isoTimestamp) return '';
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return '';
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return `${date.getDate()} ${MONTH_SHORT[date.getMonth()]} ${date.getFullYear()}`;
}
