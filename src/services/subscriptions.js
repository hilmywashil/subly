import api from './api.js';

export async function getSubscriptions(params = {}) {
  const { data } = await api.get('/subscriptions', { params });
  return data.data || [];
}

export async function getSubscriptionDetail(id) {
  const { data } = await api.get(`/subscriptions/${id}`);
  return data.data;
}

export async function createSubscription(payload) {
  const { data } = await api.post('/subscriptions', payload);
  return data.data;
}

export async function updateSubscription(id, payload) {
  const { data } = await api.put(`/subscriptions/${id}`, payload);
  return data.data;
}

export async function deleteSubscription(id) {
  const { data } = await api.delete(`/subscriptions/${id}`);
  return data;
}
