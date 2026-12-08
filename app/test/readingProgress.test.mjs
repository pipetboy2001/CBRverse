import test from 'node:test';
import assert from 'node:assert';
import { loadPage, savePage } from '../src/readingProgress.js';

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
  await savePage(store, 'local:batman año uno', '1', 7, false);
  assert.strictEqual(await loadPage(store, 'local:batman año uno', '1'), 7);
  assert.strictEqual(await loadPage(store, 'local:batman año uno', '2'), 0);
  await savePage(store, 'local:batman año uno', '1', 21, true);
  assert.strictEqual(await loadPage(store, 'local:batman año uno', '1'), 0);
});
