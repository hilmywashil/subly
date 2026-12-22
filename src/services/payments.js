import api from './api.js';

export async function getPayments(params = {}) {
  const { data } = await api.get('/payments', { params });
  return data.data || [];
}

export async function createPayment(payload) {
  const { data } = await api.post('/payments', payload);
  return data.data;
}

export async function updatePayment(id, payload) {
  const { data } = await api.put(`/payments/${id}`, payload);
  return data.data;
}

export async function deletePayment(id) {
  const { data } = await api.delete(`/payments/${id}`);
  return data;
}

export async function getCategories() {
  const { data } = await api.get('/categories');
  return data.data || [];
}

export async function createCategory(payload) {
  const { data } = await api.post('/categories', payload);
  return data.data;
}

export async function updateCategory(id, payload) {
  const { data } = await api.put(`/categories/${id}`, payload);
  return data.data;
}

export async function deleteCategory(id) {
  const { data } = await api.delete(`/categories/${id}`);
  return data;
}

export async function getAnalyticsOverview(currency) {
  const { data } = await api.get('/analytics/overview', { params: currency ? { currency } : {} });
  return data.data;
}

export async function getAnalyticsSpending(params = {}) {
  const { data } = await api.get('/analytics/spending', { params });
  return data.data;
}

export async function getAnalyticsCategories(currency) {
  const { data } = await api.get('/analytics/categories', { params: currency ? { currency } : {} });
  return data.data;
}

export async function updateSettings(payload) {
  const { data } = await api.put('/settings', payload);
  return data.data;
}

export async function changePassword(payload) {
  const { data } = await api.put('/settings/password', payload);
  return data;
}

export async function exportJsonData() {
  const { data } = await api.get('/settings/export?format=json');
  return data.data;
}

export async function downloadCsvExport(type = 'subscriptions') {
  const response = await api.get(`/settings/export?format=csv&type=${encodeURIComponent(type)}`, {
    responseType: 'blob',
  });
  const blobUrl = URL.createObjectURL(response.data);
  const anchor = document.createElement('a');
  anchor.href = blobUrl;
  anchor.download = type === 'payments' ? 'subly-payments.csv' : 'subly-subscriptions.csv';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(blobUrl);
}

export async function importJsonData(payload) {
  const { data } = await api.post('/settings/import', payload);
  return data;
}

export async function deleteUserAccount(password) {
  const { data } = await api.delete('/settings/account', { data: { password } });
  return data;
}
