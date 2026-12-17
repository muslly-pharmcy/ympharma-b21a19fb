import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareCatalog } from './compare.mjs';

const row = (code, pub = true, name = 'a') => ({
  code_hash: code === null ? null : code.repeat(64), published: pub, field_hash: name.repeat(64),
});

test('classifies without copying records', () => {
  const source = [row('1'), row('2'), row('3'), row('4', false), row('5'), row('5'), row(null)];
  const mirror = [row('1'), row('3', true, 'b'), row('4'), row('6'), row(null)];
  assert.deepEqual(compareCatalog(source, mirror), {
    sourceUnkeyedPublic: 1, mirrorUnkeyedPublic: 1, sourcePublicOnly: 1, mirrorPublicOnly: 1,
    publicationMismatch: 1, fieldsDiffer: 1, matches: 1, duplicateOrAmbiguous: 1,
  });
});

test('rejects invalid snapshots rather than guessing', () => {
  assert.throws(() => compareCatalog([{ ...row('1'), code_hash: '01' }], []), TypeError);
  assert.throws(() => compareCatalog([{ ...row('1'), published: null }], []), TypeError);
});

test('does not count two unpublished rows as a match', () => {
  assert.equal(compareCatalog([row('1', false)], [row('1', false)]).matches, 0);
  assert.equal(compareCatalog([row('1')], [row('1'), row('1', false)]).duplicateOrAmbiguous, 1);
});
