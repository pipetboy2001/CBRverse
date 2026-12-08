import test from 'node:test';
import assert from 'node:assert';
import { withPassword } from '../src/passwordRetry.js';

const locked = async (password) => {
  if (password !== 'ok') throw Object.assign(new Error(), { code: 'password' });
  return ['0001.jpg'];
};

test('asks again after a wrong password and returns the pages', async () => {
  const answers = ['no', 'ok'];
  const wrong = [];
  const pages = await withPassword(locked, async (w) => (wrong.push(w), answers.shift()));
  assert.deepStrictEqual(pages, ['0001.jpg']);
  assert.deepStrictEqual(wrong, [false, true]);
});

test('giving up and other failures are not retried', async () => {
  await assert.rejects(withPassword(locked, async () => null), { code: 'password' });
  const damaged = async () => Promise.reject(Object.assign(new Error(), { code: 'damaged' }));
  await assert.rejects(withPassword(damaged, () => assert.fail('should not ask')), { code: 'damaged' });
});
