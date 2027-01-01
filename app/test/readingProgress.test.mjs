import test from 'node:test';
import assert from 'node:assert';
import { loadPage, loadProgress, savePage } from '../src/readingProgress.js';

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
  assert.strictEqual(await loadPage(store, 'local:batman año uno', '1'), 7);
  assert.strictEqual(await loadPage(store, 'local:batman año uno', '2'), 0);
  await savePage(store, 'local:batman año uno', '1', { page: 21, total: 22, done: true });
  assert.strictEqual(await loadPage(store, 'local:batman año uno', '1'), 0);
  assert.strictEqual(await loadProgress(store, 'local:batman año uno', '1'), null);
});

test('reads pages saved before the total was stored', async () => {
  data.set('page_batman_1', '7');
  assert.deepStrictEqual(await loadProgress(store, 'batman', '1'), { page: 7, total: null });
  assert.strictEqual(await loadPage(store, 'batman', '1'), 7);
});
