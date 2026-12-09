require('dotenv').config();
const { randomInt } = require('node:crypto');
const express = require('express');
const cors = require('cors');
const {
  hitRateLimit,
  clearRateLimit,
  createUser,
  findUserByEmail,
  findUserById,
  updatePassword,
  saveResetCode,
  findResetCode,
  consumeResetCode,
  deleteUser,
  markRead,
  markUnread,
  clearHistory,
  getReadChapterSlugs,
  touchSeriesOpen,
  getLibrary,
  getTags,
  createTag,
  renameTag,
  deleteTag,
  getTagWithSeries,
  addSeriesToTag,
  removeSeriesFromTag,
  listUsers,
} = require('./db');
const { hashPassword, comparePassword, signToken, requireAuth, optionalAuth } = require('./auth');
const { sendResetCode } = require('./mail');

const app = express();
// Vercel pone la IP real del cliente en X-Forwarded-For.
app.set('trust proxy', 1);
app.use(cors());
app.use(express.json());

const MIN_PASSWORD = 8;
const validPassword = (p) => typeof p === 'string' && p.length >= MIN_PASSWORD;

// El detalle queda en el log; al cliente no se le cuenta nada interno.
function fail(res, status, err) {
  console.error(err);
  res.status(status).json({ error: 'internal error' });
}

// Cuenta el intento en cada clave y responde 429 si alguna se pasa en la ventana de 15 minutos.
// shortcut: el límite por correo permite bloquear 15 min a otra persona; sumar captcha si ocurre.
async function limited(res, limits) {
  const counts = await Promise.all(limits.map(([key]) => hitRateLimit(key)));
  if (!limits.some(([, max], i) => counts[i] > max)) return false;
  res.status(429).set('Retry-After', '900').json({ error: 'too many attempts' });
  return true;
}
const emailKey = (email) => `email:${String(email).trim().toLowerCase()}`;

app.post('/api/auth/register', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !validPassword(password)) {
    return res.status(400).json({ error: 'email and password (min 8 chars) required' });
  }
  try {
    if (await limited(res, [[`register:${req.ip}`, 10]])) return;
    const existing = await findUserByEmail(email);
    if (existing) return res.status(409).json({ error: 'email already registered' });
    const passwordHash = await hashPassword(password);
    const user = await createUser(email, passwordHash);
    res.json({ token: signToken(user.id), email: user.email });
  } catch (err) {
    fail(res, 500, err);
  }
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'email and password required' });
  try {
    if (await limited(res, [[`login:${req.ip}`, 30], [emailKey(email), 10]])) return;
    const user = await findUserByEmail(email);
    if (!user || !(await comparePassword(password, user.password_hash))) {
      return res.status(401).json({ error: 'invalid email or password' });
    }
    await clearRateLimit(emailKey(email));
    res.json({ token: signToken(user.id), email: user.email });
  } catch (err) {
    fail(res, 500, err);
  }
});

// Responde igual exista o no la cuenta.
// shortcut: el envío tarda más si la cuenta existe (el registro ya lo revela con su 409).
app.post('/api/auth/forgot', async (req, res) => {
  const { email } = req.body || {};
  if (typeof email !== 'string' || !email) return res.status(400).json({ error: 'email required' });
  try {
    if (await limited(res, [[`forgot-ip:${req.ip}`, 10], [`forgot:${emailKey(email)}`, 3]])) return;
    const user = await findUserByEmail(email);
    if (user) {
      const code = String(randomInt(1_000_000)).padStart(6, '0');
      await saveResetCode(user.id, await hashPassword(code));
      await sendResetCode(user.email, code).catch((err) => console.error(err));
    }
    res.json({ ok: true });
  } catch (err) {
    fail(res, 500, err);
  }
});

app.post('/api/auth/reset', async (req, res) => {
  const { email, code, newPassword } = req.body || {};
  if (typeof email !== 'string' || !email || typeof code !== 'string' || !code) {
    return res.status(400).json({ error: 'email and code required' });
  }
  if (!validPassword(newPassword)) {
    return res.status(400).json({ error: 'new password (min 8 chars) required' });
  }
  try {
    if (await limited(res, [[`reset-ip:${req.ip}`, 30], [`reset:${emailKey(email)}`, 5]])) return;
    const user = await findUserByEmail(email);
    const codeHash = user && (await findResetCode(user.id));
    // Consumir antes de cambiar: dos peticiones simultáneas no usan el mismo código.
    if (!codeHash || !(await comparePassword(code, codeHash)) || !(await consumeResetCode(user.id, codeHash))) {
      return res.status(400).json({ error: 'invalid code' });
    }
    await updatePassword(user.id, await hashPassword(newPassword));
    await clearRateLimit(emailKey(email));
    res.json({ ok: true });
  } catch (err) {
    fail(res, 500, err);
  }
});

app.get('/api/auth/me', requireAuth, async (req, res) => {
  try {
    const user = await findUserById(req.userId);
    if (!user) return res.status(404).json({ error: 'not found' });
    res.json({ email: user.email });
  } catch (err) {
    fail(res, 500, err);
  }
});

async function requireAdmin(req, res, next) {
  try {
    const user = await findUserById(req.userId);
    if (!user?.is_admin) return res.status(403).json({ error: 'forbidden' });
    next();
  } catch (err) {
    fail(res, 500, err);
  }
}

app.get('/api/admin/users', requireAuth, requireAdmin, async (req, res) => {
  try {
    res.json(await listUsers());
  } catch (err) {
    fail(res, 502, err);
  }
});

// Sensitive account changes need the password again, not just a token (which lasts 90 days).
async function requirePassword(req, res, next) {
  const { password } = req.body || {};
  if (typeof password !== 'string' || !password) return res.status(400).json({ error: 'password required' });
  try {
    if (await limited(res, [[`user:${req.userId}`, 10]])) return;
    const user = await findUserById(req.userId);
    if (!user) return res.status(404).json({ error: 'not found' });
    if (!(await comparePassword(password, user.password_hash))) {
      return res.status(403).json({ error: 'wrong password' });
    }
    await clearRateLimit(`user:${req.userId}`);
    next();
  } catch (err) {
    fail(res, 500, err);
  }
}

app.post('/api/auth/password', requireAuth, requirePassword, async (req, res) => {
  const { newPassword } = req.body;
  if (!validPassword(newPassword)) {
    return res.status(400).json({ error: 'new password (min 8 chars) required' });
  }
  try {
    await updatePassword(req.userId, await hashPassword(newPassword));
    res.json({ ok: true });
  } catch (err) {
    fail(res, 500, err);
  }
});

app.delete('/api/auth/me', requireAuth, requirePassword, async (req, res) => {
  try {
    await deleteUser(req.userId);
    res.json({ ok: true });
  } catch (err) {
    fail(res, 500, err);
  }
});

app.get('/api/read-status/:seriesSlug', optionalAuth, async (req, res) => {
  try {
    const readSlugs = await getReadChapterSlugs(req.userId, req.params.seriesSlug);
    res.json({ readSlugs });
  } catch (err) {
    fail(res, 502, err);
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
    fail(res, 502, err);
  }
});

app.delete('/api/read/:seriesSlug/:chapterSlug', requireAuth, async (req, res) => {
  try {
    await markUnread({ userId: req.userId, seriesSlug: req.params.seriesSlug, chapterSlug: req.params.chapterSlug });
    res.json({ ok: true });
  } catch (err) {
    fail(res, 502, err);
  }
});

// Se llama al abrir un capítulo, terminado o no, para que la serie aparezca en el historial.
app.post('/api/open', requireAuth, async (req, res) => {
  const { seriesSlug, seriesTitle, cover } = req.body || {};
  if (!seriesSlug || !seriesTitle) return res.status(400).json({ error: 'missing fields' });
  try {
    await touchSeriesOpen({ userId: req.userId, seriesSlug, seriesTitle, cover });
    res.json({ ok: true });
  } catch (err) {
    fail(res, 502, err);
  }
});

app.get('/api/library', requireAuth, async (req, res) => {
  try {
    res.json(await getLibrary(req.userId));
  } catch (err) {
    fail(res, 502, err);
  }
});

// Borra una serie del historial (leídos y "abierta"), sin tocar la serie en sí.
app.delete('/api/library/:seriesSlug', requireAuth, async (req, res) => {
  try {
    await clearHistory(req.userId, req.params.seriesSlug);
    res.json({ ok: true });
  } catch (err) {
    fail(res, 502, err);
  }
});

app.get('/api/tags', requireAuth, async (req, res) => {
  try {
    res.json(await getTags(req.userId, req.query.seriesSlug));
  } catch (err) {
    fail(res, 502, err);
  }
});

app.post('/api/tags', requireAuth, async (req, res) => {
  const name = (req.body?.name || '').trim();
  if (!name) return res.status(400).json({ error: 'name required' });
  try {
    res.json(await createTag(req.userId, name));
  } catch (err) {
    fail(res, 502, err);
  }
});

app.patch('/api/tags/:id', requireAuth, async (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  if (!name) return res.status(400).json({ error: 'name required' });
  try {
    const tag = await renameTag(req.userId, req.params.id, name);
    if (!tag) return res.status(404).json({ error: 'not found' });
    res.json(tag);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'name taken' }); // unique (user_id, name)
    fail(res, 502, err);
  }
});

app.delete('/api/tags/:id', requireAuth, async (req, res) => {
  try {
    await deleteTag(req.userId, req.params.id);
    res.json({ ok: true });
  } catch (err) {
    fail(res, 502, err);
  }
});

app.get('/api/tags/:id', requireAuth, async (req, res) => {
  try {
    const tag = await getTagWithSeries(req.userId, req.params.id);
    if (!tag) return res.status(404).json({ error: 'not found' });
    res.json(tag);
  } catch (err) {
    fail(res, 502, err);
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
    fail(res, 502, err);
  }
});

app.delete('/api/tags/:id/series/:seriesSlug', requireAuth, async (req, res) => {
  try {
    const ok = await removeSeriesFromTag(req.userId, req.params.id, req.params.seriesSlug);
    if (!ok) return res.status(404).json({ error: 'not found' });
    res.json({ ok: true });
  } catch (err) {
    fail(res, 502, err);
  }
});

// Errores fuera de las rutas (p. ej. JSON mal formado): sin trazas en la respuesta.
app.use((err, _req, res, _next) => {
  if (err.status && err.status < 500) return res.status(err.status).json({ error: 'bad request' });
  fail(res, 500, err);
});

if (require.main === module) {
  const PORT = process.env.PORT || 3001;
  app.listen(PORT, () => console.log(`marmota-reader backend on http://localhost:${PORT}`));
}

module.exports = app;
