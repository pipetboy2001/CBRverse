// Cambia esto a la IP de tu PC en la red local (ej. "http://192.168.1.50:3001")
// cuando pruebes desde un celular o emulador. "localhost" solo funciona en web.
export const BASE_URL = 'http://localhost:3001';

async function get(path) {
  const res = await fetch(`${BASE_URL}${path}`);
  if (!res.ok) throw new Error(`API ${path} -> ${res.status}`);
  return res.json();
}

export function getCatalog(q, page) {
  const params = new URLSearchParams({ q: q || '', page: String(page || 1) });
  return get(`/api/catalog?${params}`);
}

export function getSeries(slug) {
  return get(`/api/series/${slug}`);
}

export function getChapter(seriesSlug, chapterSlug) {
  return get(`/api/chapter/${seriesSlug}/${chapterSlug}`);
}

export function getLibrary() {
  return get('/api/library');
}

export async function markRead({ seriesSlug, seriesTitle, cover, chapterSlug, chapterTitle }) {
  const res = await fetch(`${BASE_URL}/api/read`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ seriesSlug, seriesTitle, cover, chapterSlug, chapterTitle }),
  });
  if (!res.ok) throw new Error(`markRead -> ${res.status}`);
  return res.json();
}
