import test from 'node:test';
import assert from 'node:assert';
import { findUpdate } from '../src/appUpdate.js';

const release = (tag, assets = ['CBRverse.apk']) => ({
  tag_name: tag,
  assets: assets.map((name) => ({ name, browser_download_url: `https://x/${name}` })),
});

test('offers only newer versions, comparing numbers and not text', () => {
  assert.deepStrictEqual(findUpdate(release('v1.10.0'), '1.9.3'), { version: '1.10.0', url: 'https://x/CBRverse.apk' });
  assert.ok(findUpdate(release('v2.0.0'), '1.9.9'));
  assert.ok(findUpdate(release('v1.7.1'), '1.7.0'));
  assert.strictEqual(findUpdate(release('v1.7.0'), '1.7.0'), null);
  assert.strictEqual(findUpdate(release('v1.9.9'), '2.0.0'), null); // build local, más nueva que el release
});

test('ignores releases that cannot be installed', () => {
  assert.strictEqual(findUpdate(release('v9.0.0', []), '1.7.0'), null);
  assert.strictEqual(findUpdate(release('nightly'), '1.7.0'), null);
});
