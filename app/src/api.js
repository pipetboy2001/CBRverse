// Cambia esto a la IP de tu PC en la red local (ej. "http://192.168.1.50:3001")
// cuando pruebes desde un celular o emulador. "localhost" solo funciona en web.
export const BASE_URL = 'http://localhost:3001';

function authHeaders(token) {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function get(path, token) {
  const res = await fetch(`${BASE_URL}${path}`, { headers: authHeaders(token) });
  if (!res.ok) throw new Error(`API ${path} -> ${res.status}`);
  return res.json();
}

async function postAuth(path, email, password) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'auth failed');
  return data;
}

export function login(email, password) {
  return postAuth('/api/auth/login', email, password);
}

export function register(email, password) {
  return postAuth('/api/auth/register', email, password);
}

export function getCatalog(q, page) {
  const params = new URLSearchParams({ q: q || '', page: String(page || 1) });
  return get(`/api/catalog?${params}`);
}

export function getSeries(slug, token) {
  return get(`/api/series/${slug}`, token);
}

export function getChapter(seriesSlug, chapterSlug) {
  return get(`/api/chapter/${seriesSlug}/${chapterSlug}`);
}

export function getLibrary(token) {
  return get('/api/library', token);
}

export async function markRead(token, { seriesSlug, seriesTitle, cover, chapterSlug, chapterTitle }) {
  const res = await fetch(`${BASE_URL}/api/read`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
    body: JSON.stringify({ seriesSlug, seriesTitle, cover, chapterSlug, chapterTitle }),
  });
  if (!res.ok) throw new Error(`markRead -> ${res.status}`);
  return res.json();
}
