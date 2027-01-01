import test from 'node:test';
import assert from 'node:assert';
import { loadDirection, loadPage, loadProgress, saveDirection, savePage } from '../src/readingProgress.js';

const data = new Map();
const store = {
  getItemAsync: async (k) => data.get(k) ?? null,
  setItemAsync: async (k, v) => {
    assert.match(k, /^[\w.-]+$/);
    data.set(k, v);
  },
  deleteItemAsync: async (k) => void data.delete(k),
};

test('resumes per chapter and starts over once finished', async () => {
  await savePage(store, 'local:batman año uno', '1', { page: 7, total: 22, done: false });
  assert.deepStrictEqual(await loadProgress(store, 'local:batman año uno', '1'), { page: 7, total: 22 });
  assert.strictEqual(await loadPage(store, 'local:batman año uno', '1', 22), 7);
  assert.strictEqual(await loadPage(store, 'local:batman año uno', '2', 22), 0);
  await savePage(store, 'local:batman año uno', '1', { page: 21, total: 22, done: true });
  assert.strictEqual(await loadPage(store, 'local:batman año uno', '1', 22), 0);
  assert.strictEqual(await loadProgress(store, 'local:batman año uno', '1'), null);
});

test('reads pages saved before the total was stored', async () => {
  data.set('page_batman_1', '7');
  assert.deepStrictEqual(await loadProgress(store, 'batman', '1'), { page: 7, total: null });
  assert.strictEqual(await loadPage(store, 'batman', '1', 22), 7);
});

test('starts over when the saved page no longer exists', async () => {
  await savePage(store, 'flash', '1', { page: 6, total: 22, done: false });
  assert.strictEqual(await loadPage(store, 'flash', '1', 7), 6);
  assert.strictEqual(await loadPage(store, 'flash', '1', 6), 0);
});

test('remembers the reading direction of each series', async () => {
  await saveDirection(store, 'local:dragon ball', 'manga');
  assert.strictEqual(await loadDirection(store, 'local:dragon ball'), 'manga');
  assert.strictEqual(await loadDirection(store, 'flash'), 'comic');
});
