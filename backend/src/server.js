require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { searchCatalog, getSeries, getChapterImages } = require('./scraper');
const {
  createUser,
  findUserByEmail,
  markRead,
  getReadChapterSlugs,
  getLibrary,
  getTags,
  createTag,
  deleteTag,
  getTagWithSeries,
  addSeriesToTag,
  removeSeriesFromTag,
} = require('./db');
const { hashPassword, comparePassword, signToken, requireAuth, optionalAuth } = require('./auth');

const app = express();
app.use(cors());
app.use(express.json());

app.post('/api/auth/register', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password || password.length < 6) {
    return res.status(400).json({ error: 'email and password (min 6 chars) required' });
  }
  try {
    const existing = await findUserByEmail(email);
    if (existing) return res.status(409).json({ error: 'email already registered' });
    const passwordHash = await hashPassword(password);
    const user = await createUser(email, passwordHash);
    res.json({ token: signToken(user.id), email: user.email });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'email and password required' });
  try {
    const user = await findUserByEmail(email);
    if (!user || !(await comparePassword(password, user.password_hash))) {
      return res.status(401).json({ error: 'invalid email or password' });
    }
    res.json({ token: signToken(user.id), email: user.email });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/catalog', async (req, res) => {
  try {
    const q = req.query.q || '';
    const page = parseInt(req.query.page, 10) || 1;
    const data = await searchCatalog({ q, page });
    res.json(data);
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.get('/api/series/:slug', optionalAuth, async (req, res) => {
  try {
    const series = await getSeries(req.params.slug);
    const readSlugs = await getReadChapterSlugs(req.userId, req.params.slug);
    res.json({ ...series, readSlugs });
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.get('/api/chapter/:seriesSlug/:chapterSlug', async (req, res) => {
  try {
    const data = await getChapterImages(req.params.seriesSlug, req.params.chapterSlug);
    res.json(data);
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.post('/api/read', requireAuth, async (req, res) => {
  const { seriesSlug, seriesTitle, cover, chapterSlug, chapterTitle } = req.body || {};
  if (!seriesSlug || !seriesTitle || !chapterSlug || !chapterTitle) {
    return res.status(400).json({ error: 'missing fields' });
  }
  try {
    await markRead({ userId: req.userId, seriesSlug, seriesTitle, cover, chapterSlug, chapterTitle });
    res.json({ ok: true });
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.get('/api/library', requireAuth, async (req, res) => {
  try {
    res.json(await getLibrary(req.userId));
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.get('/api/tags', requireAuth, async (req, res) => {
  try {
    res.json(await getTags(req.userId, req.query.seriesSlug));
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.post('/api/tags', requireAuth, async (req, res) => {
  const name = (req.body?.name || '').trim();
  if (!name) return res.status(400).json({ error: 'name required' });
  try {
    res.json(await createTag(req.userId, name));
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.delete('/api/tags/:id', requireAuth, async (req, res) => {
  try {
    await deleteTag(req.userId, req.params.id);
    res.json({ ok: true });
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.get('/api/tags/:id', requireAuth, async (req, res) => {
  try {
    const tag = await getTagWithSeries(req.userId, req.params.id);
    if (!tag) return res.status(404).json({ error: 'not found' });
    res.json(tag);
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.post('/api/tags/:id/series', requireAuth, async (req, res) => {
  const { seriesSlug, seriesTitle, cover } = req.body || {};
  if (!seriesSlug || !seriesTitle) return res.status(400).json({ error: 'missing fields' });
  try {
    const ok = await addSeriesToTag(req.userId, req.params.id, { seriesSlug, seriesTitle, cover });
    if (!ok) return res.status(404).json({ error: 'not found' });
    res.json({ ok: true });
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.delete('/api/tags/:id/series/:seriesSlug', requireAuth, async (req, res) => {
  try {
    const ok = await removeSeriesFromTag(req.userId, req.params.id, req.params.seriesSlug);
    if (!ok) return res.status(404).json({ error: 'not found' });
    res.json({ ok: true });
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

if (require.main === module) {
  const PORT = process.env.PORT || 3001;
  app.listen(PORT, () => console.log(`marmota-reader backend on http://localhost:${PORT}`));
}

module.exports = app;
