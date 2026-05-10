const TICKET_URL = import.meta.env.VITE_TICKET_SERVICE_URL || 'http://localhost:3001';
const SUPPORT_URL = import.meta.env.VITE_SUPPORT_SERVICE_URL || 'http://localhost:3002';
const NOTIFICATION_URL = import.meta.env.VITE_NOTIFICATION_SERVICE_URL || 'http://localhost:3003';
const REPORTING_URL = import.meta.env.VITE_REPORTING_SERVICE_URL || 'http://localhost:3004';

async function apiFetch(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

// ── Ticket Service ────────────────────────────────────────────────────────────
export const ticketApi = {
  getAll: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return apiFetch(`${TICKET_URL}/tickets${q ? '?' + q : ''}`);
  },
  getOne: (id) => apiFetch(`${TICKET_URL}/tickets/${id}`),
  create: (body) => apiFetch(`${TICKET_URL}/tickets`, { method: 'POST', body: JSON.stringify(body) }),
  update: (id, body) => apiFetch(`${TICKET_URL}/tickets/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  remove: (id) => apiFetch(`${TICKET_URL}/tickets/${id}`, { method: 'DELETE' }),
};

// ── Support Service ───────────────────────────────────────────────────────────
export const supportApi = {
  getByTicket: (ticketId) => apiFetch(`${SUPPORT_URL}/responses/ticket/${ticketId}`),
  addResponse: (body) => apiFetch(`${SUPPORT_URL}/responses`, { method: 'POST', body: JSON.stringify(body) }),
  remove: (id) => apiFetch(`${SUPPORT_URL}/responses/${id}`, { method: 'DELETE' }),
};

// ── Notification Service ──────────────────────────────────────────────────────
export const notificationApi = {
  getAll: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return apiFetch(`${NOTIFICATION_URL}/notifications${q ? '?' + q : ''}`);
  },
};

// ── Reporting Service ─────────────────────────────────────────────────────────
export const reportingApi = {
  getStats: () => apiFetch(`${REPORTING_URL}/stats`),
  getEvents: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return apiFetch(`${REPORTING_URL}/events${q ? '?' + q : ''}`);
  },
};
