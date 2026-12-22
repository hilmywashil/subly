/**
 * Pure business logic for Subly subscription calculations.
 * Shared across frontend, backend preview server, and unit tests.
 */

/**
 * @param {number|string} amount
 * @param {string} billingCycle
 * @param {number|string|null} [customInterval]
 * @returns {number}
 */
export function normalizeMonthlyAmount(amount, billingCycle, customInterval = null) {
  const value = Number(amount);
  if (!Number.isFinite(value) || value < 0) return 0;

  switch (billingCycle) {
    case 'weekly':
      return (value * 52) / 12;
    case 'monthly':
      return value;
    case 'quarterly':
      return value / 3;
    case 'semi_annually':
      return value / 6;
    case 'annually':
      return value / 12;
    case 'custom': {
      const days = Math.max(1, Number.parseInt(String(customInterval), 10) || 30);
      return (value * 365) / (days * 12);
    }
    default:
      return value;
  }
}

/**
 * @param {number|string} amount
 * @param {string} billingCycle
 * @param {number|string|null} [customInterval]
 * @returns {number}
 */
export function normalizeYearlyAmount(amount, billingCycle, customInterval = null) {
  const value = Number(amount);
  if (!Number.isFinite(value) || value < 0) return 0;

  switch (billingCycle) {
    case 'weekly':
      return value * 52;
    case 'monthly':
      return value * 12;
    case 'quarterly':
      return value * 4;
    case 'semi_annually':
      return value * 2;
    case 'annually':
      return value;
    case 'custom': {
      const days = Math.max(1, Number.parseInt(String(customInterval), 10) || 30);
      return (value * 365) / days;
    }
    default:
      return value * 12;
  }
}

export function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year, month1Based) {
  if (month1Based === 2) {
    return isLeapYear(year) ? 29 : 28;
  }
  if ([4, 6, 9, 11].includes(month1Based)) {
    return 30;
  }
  return 31;
}

function parseIsoDate(dateStr) {
  if (typeof dateStr !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > daysInMonth(year, month)) return null;
  return { year, month, day };
}

function formatIsoParts(year, month, day) {
  const y = String(year).padStart(4, '0');
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addMonthsClamped(dateStr, monthsToAdd) {
  const parts = parseIsoDate(dateStr);
  if (!parts) return null;
  const totalMonths = parts.year * 12 + (parts.month - 1) + monthsToAdd;
  const newYear = Math.floor(totalMonths / 12);
  const newMonth = (totalMonths % 12) + 1;
  const maxDay = daysInMonth(newYear, newMonth);
  const newDay = Math.min(parts.day, maxDay);
  return formatIsoParts(newYear, newMonth, newDay);
}

export function addDaysIso(dateStr, daysToAdd) {
  const parts = parseIsoDate(dateStr);
  if (!parts) return null;
  const dt = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  dt.setUTCDate(dt.getUTCDate() + daysToAdd);
  return formatIsoParts(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/**
 * Advances a subscription's billing date strictly according to billing cycle,
 * respecting month lengths and leap years without timezone drift.
 * @param {string} dateStr
 * @param {string} billingCycle
 * @param {number|string|null} [customInterval]
 * @returns {string|null}
 */
export function advanceBillingDate(dateStr, billingCycle, customInterval = null) {
  switch (billingCycle) {
    case 'weekly':
      return addDaysIso(dateStr, 7);
    case 'monthly':
      return addMonthsClamped(dateStr, 1);
    case 'quarterly':
      return addMonthsClamped(dateStr, 3);
    case 'semi_annually':
      return addMonthsClamped(dateStr, 6);
    case 'annually':
      return addMonthsClamped(dateStr, 12);
    case 'custom': {
      const days = Math.max(1, Number.parseInt(String(customInterval), 10) || 30);
      return addDaysIso(dateStr, days);
    }
    default:
      return addMonthsClamped(dateStr, 1);
  }
}

/**
 * Groups active subscription spending totals by currency.
 * Paused, cancelled, and expired subscriptions are excluded from active totals.
 * @param {Array<any>} subscriptions
 * @returns {Record<string, {currency: string, activeCount: number, monthly: number, yearly: number}>}
 */
export function calculateTotalsByCurrency(subscriptions) {
  /** @type {Record<string, {currency: string, activeCount: number, monthly: number, yearly: number}>} */
  const totals = {};
  if (!Array.isArray(subscriptions)) return totals;

  for (const sub of subscriptions) {
    if (!sub || sub.status !== 'active') continue;
    const currency = sub.currency || 'IDR';
    if (!totals[currency]) {
      totals[currency] = {
        currency,
        activeCount: 0,
        monthly: 0,
        yearly: 0,
      };
    }
    totals[currency].activeCount += 1;
    totals[currency].monthly += normalizeMonthlyAmount(sub.amount, sub.billing_cycle, sub.custom_interval);
    totals[currency].yearly += normalizeYearlyAmount(sub.amount, sub.billing_cycle, sub.custom_interval);
  }

  for (const key of Object.keys(totals)) {
    totals[key].monthly = Math.round(totals[key].monthly * 100) / 100;
    totals[key].yearly = Math.round(totals[key].yearly * 100) / 100;
  }

  return totals;
}

/**
 * Computes active monthly spending breakdown by category for a single currency.
 */
export function calculateCategoryBreakdown(subscriptions, categories, currency) {
  const categoryMap = new Map();
  for (const cat of categories || []) {
    categoryMap.set(String(cat.id), cat);
  }

  const buckets = new Map();
  for (const sub of subscriptions || []) {
    if (!sub || sub.status !== 'active') continue;
    if ((sub.currency || 'IDR') !== currency) continue;

    const cat = categoryMap.get(String(sub.category_id));
    const key = cat ? String(cat.id) : 'uncategorized';
    const existing = buckets.get(key) || {
      category_id: cat ? cat.id : null,
      name: cat ? cat.name : 'Uncategorized',
      color: cat ? cat.color : '#64748b',
      icon: cat ? cat.icon : 'bi-grid',
      monthly: 0,
      yearly: 0,
      count: 0,
    };

    existing.monthly += normalizeMonthlyAmount(sub.amount, sub.billing_cycle, sub.custom_interval);
    existing.yearly += normalizeYearlyAmount(sub.amount, sub.billing_cycle, sub.custom_interval);
    existing.count += 1;
    buckets.set(key, existing);
  }

  return Array.from(buckets.values())
    .map((item) => ({
      ...item,
      monthly: Math.round(item.monthly * 100) / 100,
      yearly: Math.round(item.yearly * 100) / 100,
    }))
    .sort((a, b) => b.monthly - a.monthly);
}

/**
 * Computes upcoming active subscriptions due within `daysAhead` days (or overdue if includeOverdue).
 */
export function getUpcomingSubscriptions(subscriptions, todayIso, daysAhead = 30, includeOverdue = true) {
  const today = parseIsoDate(todayIso);
  if (!today || !Array.isArray(subscriptions)) return [];
  const todayMs = Date.UTC(today.year, today.month - 1, today.day);

  return subscriptions
    .filter((sub) => sub && sub.status === 'active' && parseIsoDate(sub.next_payment_date))
    .map((sub) => {
      const due = parseIsoDate(sub.next_payment_date);
      const dueMs = Date.UTC(due.year, due.month - 1, due.day);
      const diffDays = Math.round((dueMs - todayMs) / (24 * 60 * 60 * 1000));
      return { ...sub, days_until_due: diffDays };
    })
    .filter((sub) => (includeOverdue ? sub.days_until_due <= daysAhead : sub.days_until_due >= 0 && sub.days_until_due <= daysAhead))
    .sort((a, b) => a.days_until_due - b.days_until_due);
}

/**
 * Computes monthly actual recorded payment totals for the last `monthsCount` months in a single currency.
 */
export function calculateMonthlyPaymentSeries(payments, currency, endYearMonth, monthsCount = 6) {
  const match = /^(\d{4})-(\d{2})$/.exec(endYearMonth || '');
  const now = new Date();
  const endYear = match ? Number(match[1]) : now.getFullYear();
  const endMonth = match ? Number(match[2]) : now.getMonth() + 1;

  const series = [];
  const indexMap = new Map();
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  for (let i = monthsCount - 1; i >= 0; i -= 1) {
    const total = endYear * 12 + (endMonth - 1) - i;
    const y = Math.floor(total / 12);
    const m = (total % 12) + 1;
    const key = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}`;
    const entry = {
      monthKey: key,
      label: `${monthNames[m - 1]} ${String(y).slice(-2)}`,
      actual: 0,
    };
    series.push(entry);
    indexMap.set(key, entry);
  }

  for (const payment of payments || []) {
    if (!payment || payment.status !== 'paid') continue;
    if ((payment.currency || 'IDR') !== currency) continue;
    if (typeof payment.payment_date !== 'string') continue;
    const key = payment.payment_date.slice(0, 7);
    const bucket = indexMap.get(key);
    if (bucket) {
      bucket.actual += Number(payment.amount) || 0;
    }
  }

  return series.map((item) => ({
    ...item,
    actual: Math.round(item.actual * 100) / 100,
  }));
}

/**
 * Neutralizes spreadsheet formula injection for CSV cells and wraps safely in quotes.
 */
export function escapeCsvCell(value) {
  let str = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsv(headers, rows) {
  const headerLine = headers.map((h) => escapeCsvCell(h)).join(',');
  const dataLines = rows.map((row) => row.map((cell) => escapeCsvCell(cell)).join(','));
  return [headerLine, ...dataLines].join('\r\n');
}

export function isValidIsoDate(dateStr) {
  return parseIsoDate(dateStr) !== null;
}
