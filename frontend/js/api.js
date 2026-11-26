// Thin client for the backend. If the page is opened from a different port
// (e.g. VS Code Live Server), it talks to the backend on :3000.

const BASE = location.port && location.port !== '3000' && location.hostname === 'localhost'
  ? 'http://localhost:3000'
  : '';

async function request(path, options = {}) {
  const res = await fetch(BASE + path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export const api = {
  health: () => request('/api/health'),
  presets: () => request('/api/presets'),
  list: () => request('/api/compositions'),
  get: (id) => request(`/api/compositions/${encodeURIComponent(id)}`),
  save: (name, author, params) =>
    request('/api/compositions', { method: 'POST', body: JSON.stringify({ name, author, params }) }),
  like: (id) => request(`/api/compositions/${encodeURIComponent(id)}/like`, { method: 'POST' }),
};
