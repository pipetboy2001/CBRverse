// Cada ruta que recibe un id por la URL o el body debe operar sobre los datos
// del usuario del token, nunca sobre el id que venga en la petición. Contra un
// stand-in de src/db.js; nunca toca la base real.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');

process.env.JWT_SECRET = 'test';
const calls = [];
const dbPath = require.resolve('../src/db');
require.cache[dbPath] = {
  id: dbPath,
  filename: dbPath,
  loaded: true,
  exports: {
    touchLastSeen: () => {},
    findUserById: async (id) => (id === 1 ? { id: 1, is_admin: true } : { id, is_admin: false }),
    listUsers: async () => {
      calls.push(['listUsers']);
      return [];
    },
    clearHistory: async (userId, seriesSlug) => {
      calls.push(['clearHistory', userId, seriesSlug]);
    },
    getTags: async (userId, seriesSlug) => {
      calls.push(['getTags', userId, seriesSlug]);
      return [];
    },
    createTag: async (userId, name) => {
      calls.push(['createTag', userId, name]);
      return { id: 1, name };
    },
    renameTag: async (userId, tagId, name) => {
      calls.push(['renameTag', userId, tagId, name]);
      return { id: tagId, name };
    },
    deleteTag: async (userId, tagId) => {
      calls.push(['deleteTag', userId, tagId]);
    },
    getTagWithSeries: async (userId, tagId) => {
      calls.push(['getTagWithSeries', userId, tagId]);
      return { id: tagId, series: [] };
    },
    addSeriesToTag: async (userId, tagId, series) => {
      calls.push(['addSeriesToTag', userId, tagId, series]);
      return true;
    },
    removeSeriesFromTag: async (userId, tagId, seriesSlug) => {
      calls.push(['removeSeriesFromTag', userId, tagId, seriesSlug]);
      return true;
    },
  },
};
const app = require('../src/server');
const { signToken } = require('../src/auth');

let server;
before(() => new Promise((ok) => (server = app.listen(0, ok))));
after(() => server.close());
beforeEach(() => {
  calls.length = 0;
});

const call = async (method, path, body, token) => {
  const res = await fetch(`http://localhost:${server.address().port}/api/${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
};

test('requireAdmin corta en 403 a quien no es admin, sin llegar a listUsers', async () => {
  assert.strictEqual((await call('GET', 'admin/users', null, signToken(2))).status, 403);
  assert.deepStrictEqual(calls, []);
});

test('requireAdmin deja pasar a un admin', async () => {
  assert.strictEqual((await call('GET', 'admin/users', null, signToken(1))).status, 200);
  assert.deepStrictEqual(calls, [['listUsers']]);
});

test('sin token o con uno inválido, 401 y nada toca la base', async () => {
  assert.strictEqual((await call('GET', 'admin/users', null, null)).status, 401);
  assert.strictEqual((await call('GET', 'admin/users', null, 'basura')).status, 401);
  assert.deepStrictEqual(calls, []);
});

test('library y tags usan el id del token, no el que venga en la URL o el body', async () => {
  const token = signToken(2);
  await call('DELETE', 'library/una-serie', null, token);
  await call('GET', 'tags', null, token);
  await call('POST', 'tags', { name: 'favoritos', userId: 99 }, token);
  await call('PATCH', 'tags/7', { name: 'nuevo-nombre', userId: 99 }, token);
  await call('GET', 'tags/7', null, token);
  await call('POST', 'tags/7/series', { seriesSlug: 's', seriesTitle: 't', userId: 99 }, token);
  await call('DELETE', 'tags/7/series/s', null, token);
  await call('DELETE', 'tags/7', null, token);

  for (const [, userId] of calls) {
    assert.strictEqual(userId, 2, `la llamada ${calls} debería usar el id del token (2), no el del body`);
  }
  assert.deepStrictEqual(
    calls.map(([name]) => name),
    [
      'clearHistory',
      'getTags',
      'createTag',
      'renameTag',
      'getTagWithSeries',
      'addSeriesToTag',
      'removeSeriesFromTag',
      'deleteTag',
    ],
  );
});
