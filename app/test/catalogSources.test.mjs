import { test } from 'node:test';
import assert from 'node:assert';
import { SOURCES, sourceOf } from '../src/catalogSources.js';

test('each series goes to the source that published it', () => {
  assert.strictEqual(sourceOf('deadpool-1997'), SOURCES.marmota); // los historiales guardados no llevan prefijo
  assert.strictEqual(sourceOf('mb:hulk'), SOURCES.megabanana);
  assert.throws(() => sourceOf('otra:hulk'), /fuente desconocida/); // nunca cae en marmota
});
