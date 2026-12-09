// Account and list-rename endpoints against an in-memory stand-in for src/db.js; never touches the real database.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');

process.env.JWT_SECRET = 'test';
let users;
const attempts = new Map();
const resets = new Map();
const sent = [];
const mailPath = require.resolve('../src/mail');
require.cache[mailPath] = {
  id: mailPath,
  filename: mailPath,
  loaded: true,
  exports: { sendResetCode: async (to, code) => void sent.push({ to, code }) },
};
const dbPath = require.resolve('../src/db');
require.cache[dbPath] = {
  id: dbPath,
  filename: dbPath,
  loaded: true,
  exports: {
    touchLastSeen: () => {},
    saveResetCode: async (id, hash) => void resets.set(id, hash),
    findResetCode: async (id) => resets.get(id) || null,
    consumeResetCode: async (id, hash) => resets.get(id) === hash && resets.delete(id),
    hitRateLimit: async (key) => attempts.set(key, (attempts.get(key) || 0) + 1).get(key),
    clearRateLimit: async (key) => void attempts.delete(key),
    findUserById: async (id) => users.find((u) => u.id === id) || null,
    findUserByEmail: async (email) => users.find((u) => u.email === email) || null,
    updatePassword: async (id, hash) => void (users.find((u) => u.id === id).password_hash = hash),
    renameTag: async (userId, tagId, name) => {
      if (name === 'Repetida') throw Object.assign(new Error('duplicate key'), { code: '23505' });
      return userId === 1 && tagId === '7' ? { id: 7, name } : null;
    },
    deleteUser: async (id) => void (users = users.filter((u) => u.id !== id)),
  },
};
const app = require('../src/server');
const { hashPassword, signToken } = require('../src/auth');

let server;
before(() => new Promise((ok) => (server = app.listen(0, ok))));
after(() => server.close());
beforeEach(async () => {
  attempts.clear();
  resets.clear();
  sent.length = 0;
  const password_hash = await hashPassword('secret12');
  users = [
    { id: 1, email: 'a@test.dev', password_hash },
    { id: 2, email: 'b@test.dev', password_hash },
  ];
});

const call = async (method, path, body, token = signToken(1)) => {
  const res = await fetch(`http://localhost:${server.address().port}/api/${path.startsWith('tags/') ? '' : 'auth/'}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
};

test('me returns only the email', async () => {
  assert.deepStrictEqual(await call('GET', 'me'), { status: 200, body: { email: 'a@test.dev' } });
});

test('every account endpoint needs a token', async () => {
  for (const [m, p] of [['GET', 'me'], ['POST', 'password'], ['DELETE', 'me']]) {
    assert.strictEqual((await call(m, p, m === 'GET' ? undefined : { password: 'secret12' }, null)).status, 401);
  }
});

test('changing the password swaps which one logs in', async () => {
  assert.strictEqual((await call('POST', 'password', { password: 'nope', newPassword: 'secret22' })).status, 403);
  assert.strictEqual((await call('POST', 'password', { password: 'secret12', newPassword: 'short' })).status, 400);
  assert.strictEqual((await call('POST', 'password', { password: 'secret12', newPassword: 'secret22' })).status, 200);
  assert.strictEqual((await call('POST', 'login', { email: 'a@test.dev', password: 'secret12' })).status, 401);
  assert.strictEqual((await call('POST', 'login', { email: 'a@test.dev', password: 'secret22' })).status, 200);
});

test('deleting needs the right password and only removes that user', async () => {
  assert.strictEqual((await call('DELETE', 'me')).status, 400);
  assert.strictEqual((await call('DELETE', 'me', { password: 'nope' })).status, 403);
  assert.strictEqual(users.length, 2);
  assert.strictEqual((await call('DELETE', 'me', { password: 'secret12' })).status, 200);
  assert.deepStrictEqual(users.map((u) => u.id), [2]);
  assert.strictEqual((await call('GET', 'me')).status, 404);
});

test('renaming a list trims, and rejects blanks, duplicates and lists of others', async () => {
  assert.deepStrictEqual(await call('PATCH', 'tags/7', { name: ' Ver más adelante ' }), {
    status: 200,
    body: { id: 7, name: 'Ver más adelante' },
  });
  assert.strictEqual((await call('PATCH', 'tags/7', { name: '  ' })).status, 400);
  assert.strictEqual((await call('PATCH', 'tags/7', { name: 'Repetida' })).status, 409);
  assert.strictEqual((await call('PATCH', 'tags/7', { name: 'x' }, signToken(2))).status, 404);
});

test('too many logins on one account get 429, even with the right password', async () => {
  const login = (password) => call('POST', 'login', { email: 'a@test.dev', password });
  for (let i = 0; i < 10; i++) assert.strictEqual((await login('nope')).status, 401);
  assert.strictEqual((await login('secret12')).status, 429);
});

test('guessing the password with a stolen token is limited too', async () => {
  for (let i = 0; i < 10; i++) assert.strictEqual((await call('DELETE', 'me', { password: 'nope' })).status, 403);
  assert.strictEqual((await call('DELETE', 'me', { password: 'secret12' })).status, 429);
});

test('a database failure does not leak its message', async (t) => {
  t.mock.method(console, 'error', () => {});
  const original = users;
  users = null;
  assert.deepStrictEqual(await call('GET', 'me'), { status: 500, body: { error: 'internal error' } });
  users = original;
});

test('forgot answers the same for unknown emails and mails nothing', async () => {
  assert.deepStrictEqual(await call('POST', 'forgot', { email: 'no@test.dev' }), { status: 200, body: { ok: true } });
  assert.strictEqual(sent.length, 0);
});

test('the mailed code changes the password once', async () => {
  const email = 'a@test.dev';
  assert.deepStrictEqual(await call('POST', 'forgot', { email }), { status: 200, body: { ok: true } });
  const [{ code }] = sent;
  const reset = (c) => call('POST', 'reset', { email, code: c, newPassword: 'brandnew1' });
  assert.strictEqual((await reset(code === '000000' ? '111111' : '000000')).status, 400);
  assert.strictEqual((await reset(code)).status, 200);
  assert.strictEqual((await reset(code)).status, 400);
  assert.strictEqual((await call('POST', 'login', { email, password: 'brandnew1' })).status, 200);
});

test('code guessing is cut off', async () => {
  const guess = () => call('POST', 'reset', { email: 'a@test.dev', code: '1', newPassword: 'brandnew1' });
  for (let i = 0; i < 5; i++) assert.strictEqual((await guess()).status, 400);
  assert.strictEqual((await guess()).status, 429);
});
