import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeMonthlyAmount,
  normalizeYearlyAmount,
  advanceBillingDate,
  calculateTotalsByCurrency,
  calculateCategoryBreakdown,
  getUpcomingSubscriptions,
  calculateMonthlyPaymentSeries,
  escapeCsvCell,
  isValidIsoDate,
} from './calculations.js';

test('monthly and yearly normalization covers all billing cycles', () => {
  assert.equal(Math.round(normalizeMonthlyAmount(120000, 'weekly') * 100) / 100, 520000);
  assert.equal(normalizeMonthlyAmount(100000, 'monthly'), 100000);
  assert.equal(normalizeMonthlyAmount(300000, 'quarterly'), 100000);
  assert.equal(normalizeMonthlyAmount(600000, 'semi_annually'), 100000);
  assert.equal(normalizeMonthlyAmount(1200000, 'annually'), 100000);
  assert.equal(Math.round(normalizeMonthlyAmount(100000, 'custom', 365)), Math.round(100000 / 12));

  assert.equal(normalizeYearlyAmount(10000, 'weekly'), 520000);
  assert.equal(normalizeYearlyAmount(100000, 'monthly'), 1200000);
  assert.equal(normalizeYearlyAmount(250000, 'quarterly'), 1000000);
  assert.equal(normalizeYearlyAmount(500000, 'semi_annually'), 1000000);
  assert.equal(normalizeYearlyAmount(1500000, 'annually'), 1500000);
});

test('advanceBillingDate respects month lengths and leap years', () => {
  assert.equal(advanceBillingDate('2024-01-31', 'monthly'), '2024-02-29');
  assert.equal(advanceBillingDate('2025-01-31', 'monthly'), '2025-02-28');
  assert.equal(advanceBillingDate('2024-02-29', 'annually'), '2025-02-28');
  assert.equal(advanceBillingDate('2026-11-30', 'quarterly'), '2027-02-28');
  assert.equal(advanceBillingDate('2026-08-31', 'semi_annually'), '2027-02-28');
  assert.equal(advanceBillingDate('2026-12-28', 'weekly'), '2027-01-04');
  assert.equal(advanceBillingDate('2026-01-01', 'custom', 45), '2026-02-15');
});

test('calculateTotalsByCurrency excludes paused, cancelled, and expired subscriptions and separates currencies', () => {
  const subs = [
    { id: 1, currency: 'IDR', amount: 186000, billing_cycle: 'monthly', status: 'active' },
    { id: 2, currency: 'IDR', amount: 1200000, billing_cycle: 'annually', status: 'active' },
    { id: 3, currency: 'IDR', amount: 99000, billing_cycle: 'monthly', status: 'paused' },
    { id: 4, currency: 'IDR', amount: 50000, billing_cycle: 'monthly', status: 'cancelled' },
    { id: 5, currency: 'IDR', amount: 75000, billing_cycle: 'monthly', status: 'expired' },
    { id: 6, currency: 'USD', amount: 12, billing_cycle: 'monthly', status: 'active' },
  ];

  const totals = calculateTotalsByCurrency(subs);
  assert.equal(totals.IDR.activeCount, 2);
  assert.equal(totals.IDR.monthly, 286000);
  assert.equal(totals.IDR.yearly, 3432000);
  assert.equal(totals.USD.activeCount, 1);
  assert.equal(totals.USD.monthly, 12);
  assert.equal(totals.USD.yearly, 144);
});

test('calculateCategoryBreakdown aggregates only active subscriptions of selected currency', () => {
  const cats = [
    { id: 1, name: 'Entertainment', color: '#dc2626', icon: 'bi-tv' },
    { id: 2, name: 'Cloud', color: '#0ea5e9', icon: 'bi-cloud' },
  ];
  const subs = [
    { id: 1, category_id: 1, currency: 'IDR', amount: 100000, billing_cycle: 'monthly', status: 'active' },
    { id: 2, category_id: 1, currency: 'USD', amount: 10, billing_cycle: 'monthly', status: 'active' },
    { id: 3, category_id: 2, currency: 'IDR', amount: 60000, billing_cycle: 'quarterly', status: 'active' },
    { id: 4, category_id: 2, currency: 'IDR', amount: 50000, billing_cycle: 'monthly', status: 'paused' },
  ];

  const breakdown = calculateCategoryBreakdown(subs, cats, 'IDR');
  assert.equal(breakdown.length, 2);
  assert.equal(breakdown[0].name, 'Entertainment');
  assert.equal(breakdown[0].monthly, 100000);
  assert.equal(breakdown[1].name, 'Cloud');
  assert.equal(breakdown[1].monthly, 20000);
});

test('getUpcomingSubscriptions orders by due date and ignores non-active', () => {
  const subs = [
    { id: 1, name: 'Late', status: 'active', next_payment_date: '2026-12-20' },
    { id: 2, name: 'Soon', status: 'active', next_payment_date: '2026-12-25' },
    { id: 3, name: 'Paused', status: 'paused', next_payment_date: '2026-12-23' },
    { id: 4, name: 'Far', status: 'active', next_payment_date: '2027-03-01' },
  ];

  const upcoming = getUpcomingSubscriptions(subs, '2026-12-22', 30);
  assert.deepEqual(upcoming.map((s) => s.name), ['Late', 'Soon']);
  assert.equal(upcoming[0].days_until_due, -2);
  assert.equal(upcoming[1].days_until_due, 3);
});

test('calculateMonthlyPaymentSeries groups paid records strictly by currency and month', () => {
  const payments = [
    { amount: 100000, currency: 'IDR', payment_date: '2026-11-05', status: 'paid' },
    { amount: 50000, currency: 'IDR', payment_date: '2026-11-20', status: 'paid' },
    { amount: 80000, currency: 'IDR', payment_date: '2026-12-01', status: 'failed' },
    { amount: 12, currency: 'USD', payment_date: '2026-12-01', status: 'paid' },
  ];

  const series = calculateMonthlyPaymentSeries(payments, 'IDR', '2026-12', 3);
  assert.equal(series.length, 3);
  assert.equal(series[0].monthKey, '2026-10');
  assert.equal(series[0].actual, 0);
  assert.equal(series[1].monthKey, '2026-11');
  assert.equal(series[1].actual, 150000);
  assert.equal(series[2].monthKey, '2026-12');
  assert.equal(series[2].actual, 0);
});

test('escapeCsvCell neutralizes formula injection and quotes delimiters', () => {
  assert.equal(escapeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(escapeCsvCell('+cmd'), "'+cmd");
  assert.equal(escapeCsvCell('Hello, "World"'), '"Hello, ""World"""');
  assert.equal(escapeCsvCell('Netflix'), 'Netflix');
});

test('isValidIsoDate rejects impossible calendar dates', () => {
  assert.equal(isValidIsoDate('2024-02-29'), true);
  assert.equal(isValidIsoDate('2025-02-29'), false);
  assert.equal(isValidIsoDate('2026-13-01'), false);
  assert.equal(isValidIsoDate('not-a-date'), false);
});
