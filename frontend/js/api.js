/* ==========================================================================
   MediCare HMS - API Client (Vanilla JS Fetch Wrapper)
   ========================================================================== */

const API_BASE = '/api';

const Api = {
  getToken() {
    return localStorage.getItem('medicare_token');
  },

  setSession(token, user) {
    localStorage.setItem('medicare_token', token);
    localStorage.setItem('medicare_user', JSON.stringify(user));
  },

  getUser() {
    try {
      return JSON.parse(localStorage.getItem('medicare_user') || 'null');
    } catch {
      return null;
    }
  },

  clearSession() {
    localStorage.removeItem('medicare_token');
    localStorage.removeItem('medicare_user');
  },

  async request(endpoint, options = {}) {
    const token = this.getToken();
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const config = {
      ...options,
      headers,
    };

    if (config.body && typeof config.body === 'object') {
      config.body = JSON.stringify(config.body);
    }

    let response;
    try {
      response = await fetch(`${API_BASE}${endpoint}`, config);
    } catch {
      throw new Error('Cannot reach server. Please ensure the backend server is running.');
    }

    const data = await response.json().catch(() => ({}));

    if (response.status === 401 && !endpoint.startsWith('/auth/login')) {
      this.clearSession();
      window.location.href = '/login.html';
      throw new Error(data.message || 'Session expired. Redirecting to login...');
    }

    if (!response.ok || data.success === false) {
      throw new Error(data.message || `Request failed (${response.status})`);
    }

    return data;
  },

  get(endpoint, params = null) {
    let url = endpoint;
    if (params) {
      const qs = new URLSearchParams();
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') {
          qs.append(k, v);
        }
      });
      const str = qs.toString();
      if (str) url += `?${str}`;
    }
    return this.request(url, { method: 'GET' });
  },

  post(endpoint, body) {
    return this.request(endpoint, { method: 'POST', body });
  },

  put(endpoint, body) {
    return this.request(endpoint, { method: 'PUT', body });
  },

  patch(endpoint, body) {
    return this.request(endpoint, { method: 'PATCH', body });
  },

  del(endpoint) {
    return this.request(endpoint, { method: 'DELETE' });
  },
};

window.Api = Api;
