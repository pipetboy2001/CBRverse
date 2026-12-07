// Account and list-rename endpoints against an in-memory stand-in for src/db.js; never touches the real database.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');

process.env.JWT_SECRET = 'test';
let users;
const dbPath = require.resolve('../src/db');
require.cache[dbPath] = {
  id: dbPath,
  filename: dbPath,
  loaded: true,
  exports: {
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
  const password_hash = await hashPassword('secret1');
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
    assert.strictEqual((await call(m, p, m === 'GET' ? undefined : { password: 'secret1' }, null)).status, 401);
  }
});

test('changing the password swaps which one logs in', async () => {
  assert.strictEqual((await call('POST', 'password', { password: 'nope', newPassword: 'secret2' })).status, 403);
  assert.strictEqual((await call('POST', 'password', { password: 'secret1', newPassword: 'short' })).status, 400);
  assert.strictEqual((await call('POST', 'password', { password: 'secret1', newPassword: 'secret2' })).status, 200);
  assert.strictEqual((await call('POST', 'login', { email: 'a@test.dev', password: 'secret1' })).status, 401);
  assert.strictEqual((await call('POST', 'login', { email: 'a@test.dev', password: 'secret2' })).status, 200);
});

test('deleting needs the right password and only removes that user', async () => {
  assert.strictEqual((await call('DELETE', 'me')).status, 400);
  assert.strictEqual((await call('DELETE', 'me', { password: 'nope' })).status, 403);
  assert.strictEqual(users.length, 2);
  assert.strictEqual((await call('DELETE', 'me', { password: 'secret1' })).status, 200);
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
