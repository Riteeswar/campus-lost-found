/**
 * public/js/api.js
 * ------------------------------------------------------------------
 * One thin wrapper around fetch() used by every page.
 *
 * Responsibilities:
 *   - attach the JWT from localStorage to each request
 *   - send JSON or multipart form data automatically
 *   - throw a typed ApiError carrying the HTTP status and field errors
 *   - clear the stored token on a 401 so the UI can send the user to login
 *
 * Everything else in the frontend talks to the API through this file,
 * so there is exactly one place where URLs and headers are built.
 * ------------------------------------------------------------------
 */

const TOKEN_KEY = 'clf_token';
const USER_KEY = 'clf_user';

export const tokenStore = {
  getToken() {
    return localStorage.getItem(TOKEN_KEY);
  },
  getUser() {
    try {
      return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
    } catch {
      return null;
    }
  },
  save(token, user) {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  },
  saveUser(user) {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  },
  clear() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  },
};

/** Error thrown for any non-2xx response. */
export class ApiError extends Error {
  constructor(message, status, errors = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
  }
}

/**
 * @param {string} path  - path after /api, e.g. "/items?page=1"
 * @param {object} opts  - { method, body, auth }
 */
export async function apiRequest(path, { method = 'GET', body, auth = true } = {}) {
  const headers = {};
  const options = { method, headers };

  if (auth) {
    const token = tokenStore.getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  if (body instanceof FormData) {
    // Let the browser set the multipart boundary itself
    options.body = body;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(`/api${path}`, options);
  } catch (networkError) {
    throw new ApiError('Cannot reach the server. Is it running?', 0);
  }

  let payload = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    payload = await response.json().catch(() => null);
  }

  if (!response.ok) {
    if (response.status === 401) tokenStore.clear();
    throw new ApiError(
      payload?.message || `Request failed with status ${response.status}`,
      response.status,
      payload?.errors || []
    );
  }

  return payload;
}

/* ------------------------------------------------------------------ */
/* Resource helpers - keep the endpoints in one readable list          */
/* ------------------------------------------------------------------ */

export const authApi = {
  register: (data) => apiRequest('/auth/register', { method: 'POST', body: data, auth: false }),
  login: (data) => apiRequest('/auth/login', { method: 'POST', body: data, auth: false }),
  logout: () => apiRequest('/auth/logout', { method: 'POST' }),
  me: () => apiRequest('/auth/me'),
};

export const itemsApi = {
  list: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
    ).toString();
    return apiRequest(`/items${qs ? `?${qs}` : ''}`);
  },
  meta: () => apiRequest('/items/meta', { auth: false }),
  stats: () => apiRequest('/items/stats/summary', { auth: false }),
  get: (id) => apiRequest(`/items/${id}`),
  mine: () => apiRequest('/items/mine'),
  duplicates: (params) => {
    const qs = new URLSearchParams(params).toString();
    return apiRequest(`/items/duplicates?${qs}`, { auth: false });
  },
  create: (formData) => apiRequest('/items', { method: 'POST', body: formData }),
  update: (id, formData) => apiRequest(`/items/${id}`, { method: 'PUT', body: formData }),
  remove: (id) => apiRequest(`/items/${id}`, { method: 'DELETE' }),
};

export const claimsApi = {
  create: (itemId, data) => apiRequest(`/items/${itemId}/claims`, { method: 'POST', body: data }),
  forItem: (itemId) => apiRequest(`/items/${itemId}/claims`),
  mine: () => apiRequest('/claims/mine'),
  received: () => apiRequest('/claims/received'),
  update: (id, data) => apiRequest(`/claims/${id}`, { method: 'PATCH', body: data }),
  remove: (id) => apiRequest(`/claims/${id}`, { method: 'DELETE' }),
};

export const adminApi = {
  stats: () => apiRequest('/admin/stats'),
  items: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return apiRequest(`/admin/items${qs ? `?${qs}` : ''}`);
  },
  claims: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return apiRequest(`/admin/claims${qs ? `?${qs}` : ''}`);
  },
  setItemStatus: (id, status) =>
    apiRequest(`/admin/items/${id}/status`, { method: 'PATCH', body: { status } }),
  deleteItem: (id) => apiRequest(`/admin/items/${id}`, { method: 'DELETE' }),
};
