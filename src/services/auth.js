import api, { setCsrfToken } from './api.js';

export async function registerUser(payload) {
  const { data } = await api.post('/auth/register', payload);
  if (data?.data?.csrfToken) setCsrfToken(data.data.csrfToken);
  return data.data;
}

export async function loginUser(payload) {
  const { data } = await api.post('/auth/login', payload);
  if (data?.data?.csrfToken) setCsrfToken(data.data.csrfToken);
  return data.data;
}

export async function logoutUser() {
  try {
    await api.post('/auth/logout');
  } finally {
    setCsrfToken('');
  }
}

export async function fetchCurrentUser() {
  const { data } = await api.get('/auth/me');
  if (data?.data?.csrfToken) setCsrfToken(data.data.csrfToken);
  return data.data;
}
