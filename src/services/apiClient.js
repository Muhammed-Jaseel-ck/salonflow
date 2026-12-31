/**
 * Central SalonFlow API Client with JWT Authorization, single-flight token
 * refresh on HTTP 401, and normalized { code, detail, errors, status } errors.
 */

const TOKENS_STORAGE_KEY = 'salonflow_jwt_tokens_v1';

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api'
).replace(/\/+$/, '');

export function deriveWsBaseUrl() {
  if (import.meta.env.VITE_WS_BASE_URL) {
    return import.meta.env.VITE_WS_BASE_URL.replace(/\/+$/, '');
  }
  try {
    const parsed = new URL(API_BASE_URL);
    const wsProtocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${wsProtocol}//${parsed.host}/ws`;
  } catch {
    return 'ws://localhost:8000/ws';
  }
}

export class ApiError extends Error {
  constructor({ code = 'api_error', detail = 'Request failed.', errors = {}, status = 0 }) {
    super(detail);
    this.name = 'ApiError';
    this.code = code;
    this.detail = detail;
    this.errors = errors;
    this.status = status;
  }
}

export function getStoredTokens() {
  try {
    const raw = localStorage.getItem(TOKENS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.access || parsed?.refresh ? parsed : null;
  } catch {
    return null;
  }
}

export function setStoredTokens(tokens) {
  try {
    if (!tokens || (!tokens.access && !tokens.refresh)) {
      localStorage.removeItem(TOKENS_STORAGE_KEY);
    } else {
      localStorage.setItem(TOKENS_STORAGE_KEY, JSON.stringify(tokens));
    }
  } catch {
    // ignore storage failures
  }
}

export function clearStoredTokens() {
  setStoredTokens(null);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('salonflow:auth-cleared'));
  }
}

let refreshPromise = null;

async function refreshAccessToken() {
  const tokens = getStoredTokens();
  if (!tokens?.refresh) {
    clearStoredTokens();
    return null;
  }

  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/auth/refresh/`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh: tokens.refresh }),
        });
        if (!res.ok) {
          clearStoredTokens();
          return null;
        }
        const data = await res.json();
        const nextTokens = {
          access: data.access,
          refresh: data.refresh || tokens.refresh,
        };
        setStoredTokens(nextTokens);
        return nextTokens.access;
      } catch {
        clearStoredTokens();
        return null;
      } finally {
        refreshPromise = null;
      }
    })();
  }

  return refreshPromise;
}

function buildUrl(path, params) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = new URL(`${API_BASE_URL}${normalizedPath}`, window.location.origin);
  if (params && typeof params === 'object') {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value));
      }
    });
  }
  return url.toString();
}

export async function apiRequest(
  path,
  { method = 'GET', body, params, skipAuth = false, _retried = false } = {}
) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  if (!skipAuth) {
    const tokens = getStoredTokens();
    if (tokens?.access) {
      headers.Authorization = `Bearer ${tokens.access}`;
    }
  }

  let response;
  try {
    response = await fetch(buildUrl(path, params), {
      method,
      headers,
      body:
        body === undefined
          ? undefined
          : body instanceof FormData
          ? body
          : JSON.stringify(body),
    });
  } catch (networkErr) {
    throw new ApiError({
      code: 'network_error',
      detail: 'Unable to reach SalonFlow API server. Please check backend connectivity.',
      errors: {},
      status: 0,
    });
  }

  const isAuthEndpoint =
    path.includes('/auth/login') ||
    path.includes('/auth/refresh') ||
    path.includes('/auth/register');

  if (response.status === 401 && !skipAuth && !_retried && !isAuthEndpoint) {
    const newAccess = await refreshAccessToken();
    if (newAccess) {
      return apiRequest(path, { method, body, params, skipAuth, _retried: true });
    }
  }

  if (response.status === 204) {
    return null;
  }

  let data = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    throw new ApiError({
      code: data?.code || `http_${response.status}`,
      detail: data?.detail || `Request failed with status ${response.status}.`,
      errors: data?.errors || {},
      status: response.status,
    });
  }

  return data;
}

export const api = {
  // Auth
  register: (payload) => apiRequest('/auth/register/', { method: 'POST', body: payload, skipAuth: true }),
  login: (payload) => apiRequest('/auth/login/', { method: 'POST', body: payload, skipAuth: true }),
  logout: (refresh) => apiRequest('/auth/logout/', { method: 'POST', body: { refresh } }),
  getMe: () => apiRequest('/auth/me/'),
  updateMe: (payload) => apiRequest('/auth/me/', { method: 'PATCH', body: payload }),

  // Salons
  listSalons: (params) => apiRequest('/salons/', { params }),
  createSalon: (payload) => apiRequest('/salons/', { method: 'POST', body: payload }),
  getSalon: (idOrSlug) => apiRequest(`/salons/${encodeURIComponent(idOrSlug)}/`),
  updateSalon: (idOrSlug, payload) =>
    apiRequest(`/salons/${encodeURIComponent(idOrSlug)}/`, { method: 'PATCH', body: payload }),
  getSalonQr: (salonId) => apiRequest(`/salons/${salonId}/qr/`),
  rotateSalonQr: (salonId) => apiRequest(`/salons/${salonId}/rotate-qr/`, { method: 'POST' }),

  // Services
  listServices: (params) => apiRequest('/services/', { params }),
  createService: (payload) => apiRequest('/services/', { method: 'POST', body: payload }),
  updateService: (id, payload) => apiRequest(`/services/${id}/`, { method: 'PATCH', body: payload }),
  deleteService: (id) => apiRequest(`/services/${id}/`, { method: 'DELETE' }),
  mapStaffToService: (serviceId, staffId) =>
    apiRequest(`/services/${serviceId}/staff/`, { method: 'POST', body: { staff_id: staffId } }),
  unmapStaffFromService: (serviceId, staffId) =>
    apiRequest(`/services/${serviceId}/staff/`, { method: 'DELETE', body: { staff_id: staffId } }),

  // Staff
  listStaff: (params) => apiRequest('/staff/', { params }),
  createStaff: (payload) => apiRequest('/staff/', { method: 'POST', body: payload }),
  updateStaff: (id, payload) => apiRequest(`/staff/${id}/`, { method: 'PATCH', body: payload }),
  deleteStaff: (id) => apiRequest(`/staff/${id}/`, { method: 'DELETE' }),

  // Scheduling & Availability
  getWorkingHours: (params) => apiRequest('/schedules/working-hours/', { params }),
  saveWorkingHours: (payload) =>
    apiRequest('/schedules/working-hours/', { method: 'PUT', body: payload }),
  listBreaks: (params) => apiRequest('/schedules/breaks/', { params }),
  createBreak: (payload) => apiRequest('/schedules/breaks/', { method: 'POST', body: payload }),
  deleteBreak: (id) => apiRequest(`/schedules/breaks/${id}/`, { method: 'DELETE' }),
  getAvailability: (params) => apiRequest('/availability/', { params }),

  // Appointments
  createAppointment: (payload) =>
    apiRequest('/appointments/', {
      method: 'POST',
      body: payload,
      skipAuth: !getStoredTokens()?.access,
    }),
  guestLookupAppointment: (payload) =>
    apiRequest('/appointments/guest-lookup/', { method: 'POST', body: payload, skipAuth: true }),
  guestCancelAppointment: (payload) =>
    apiRequest('/appointments/guest-cancel/', { method: 'POST', body: payload, skipAuth: true }),
  listMyAppointments: (params) => apiRequest('/appointments/my/', { params }),
  listSalonAppointments: (salonId, params) =>
    apiRequest(`/salons/${salonId}/appointments/`, { params }),
  verifyBookingToken: (token) =>
    apiRequest(`/appointments/verify-token/${encodeURIComponent(token)}/`),
  cancelAppointment: (id, reason = '') =>
    apiRequest(`/appointments/${id}/cancel/`, { method: 'POST', body: { reason } }),
  rescheduleAppointment: (id, payload) =>
    apiRequest(`/appointments/${id}/reschedule/`, { method: 'POST', body: payload }),
  checkInAppointment: (id, addToQueue = false) =>
    apiRequest(`/appointments/${id}/check-in/`, {
      method: 'POST',
      body: { add_to_queue: addToQueue },
    }),
  startAppointment: (id) => apiRequest(`/appointments/${id}/start/`, { method: 'POST' }),
  completeAppointment: (id) => apiRequest(`/appointments/${id}/complete/`, { method: 'POST' }),
  noShowAppointment: (id) => apiRequest(`/appointments/${id}/no-show/`, { method: 'POST' }),

  // Queue
  getQueue: (salonIdOrSlug, params) =>
    apiRequest(`/queue/${encodeURIComponent(salonIdOrSlug)}/`, { params }),
  joinQueue: (salonId, payload) =>
    apiRequest(`/queue/${salonId}/join/`, { method: 'POST', body: payload }),
  callQueueEntry: (id, payload = {}) =>
    apiRequest(`/queue/${id}/call/`, { method: 'POST', body: payload }),
  startQueueEntry: (id, payload = {}) =>
    apiRequest(`/queue/${id}/start/`, { method: 'POST', body: payload }),
  completeQueueEntry: (id) => apiRequest(`/queue/${id}/complete/`, { method: 'POST' }),
  skipQueueEntry: (id) => apiRequest(`/queue/${id}/skip/`, { method: 'POST' }),
  cancelQueueEntry: (id) => apiRequest(`/queue/${id}/cancel/`, { method: 'POST' }),

  // Attendance & Leaves
  attendanceCheckIn: (payload) =>
    apiRequest('/attendance/check-in/', { method: 'POST', body: payload }),
  attendanceCheckOut: (payload) =>
    apiRequest('/attendance/check-out/', { method: 'POST', body: payload }),
  getMyAttendance: (params) => apiRequest('/attendance/my/', { params }),
  getAttendanceReport: (salonId, params) =>
    apiRequest(`/attendance/salons/${salonId}/reports/`, { params }),
  correctAttendance: (id, payload) =>
    apiRequest(`/attendance/${id}/correct/`, { method: 'PATCH', body: payload }),
  listLeaves: (params) => apiRequest('/attendance/leaves/', { params }),
  createLeave: (payload) => apiRequest('/attendance/leaves/', { method: 'POST', body: payload }),
  reviewLeave: (id, decision) =>
    apiRequest(`/attendance/leaves/${id}/review/`, { method: 'POST', body: { decision } }),

  // Analytics, P&L, Expenses & Audit
  getDailySummary: (idOrSlug, params) =>
    apiRequest(`/salons/${encodeURIComponent(idOrSlug)}/daily-summary/`, { params }),
  getProfitLoss: (salonId, params) =>
    apiRequest(`/salons/${salonId}/profit-loss/`, { params }),
  listExpenses: (salonId, params) =>
    apiRequest(`/salons/${salonId}/expenses/`, { params }),
  createExpense: (salonId, payload) =>
    apiRequest(`/salons/${salonId}/expenses/`, { method: 'POST', body: payload }),
  updateExpense: (salonId, expenseId, payload) =>
    apiRequest(`/salons/${salonId}/expenses/${expenseId}/`, { method: 'PATCH', body: payload }),
  deleteExpense: (salonId, expenseId) =>
    apiRequest(`/salons/${salonId}/expenses/${expenseId}/`, { method: 'DELETE' }),
  listAuditLogs: (salonId) => apiRequest(`/salons/${salonId}/audit-logs/`),

  // Notifications
  listMyNotifications: () => apiRequest('/notifications/my/'),
  listSalonNotifications: (salonId) => apiRequest(`/salons/${salonId}/notifications/`),
  retryNotification: (id) => apiRequest(`/notifications/${id}/retry/`, { method: 'POST' }),

  // Super Admin
  getAdminOverview: () => apiRequest('/admin/overview/'),
  listAdminSalons: (params) => apiRequest('/admin/salons/', { params }),
  approveSalon: (id) => apiRequest(`/admin/salons/${id}/approve/`, { method: 'POST' }),
  rejectSalon: (id, reason = '') =>
    apiRequest(`/admin/salons/${id}/reject/`, { method: 'POST', body: { reason } }),
  listAdminSubscriptions: () => apiRequest('/admin/subscriptions/'),
  updateAdminSubscription: (id, payload) =>
    apiRequest(`/admin/subscriptions/${id}/`, { method: 'PATCH', body: payload }),
};
