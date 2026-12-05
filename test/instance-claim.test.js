import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldYieldTo } from '../src/utils/instance.js';

test('não perde a trava para uma leitura atrasada do armazenamento', () => {
  const writtenAt = 1_000_000;
  const cachedOldLock = { id: 'instancia-morta', at: writtenAt - 900_000 };
  assert.equal(shouldYieldTo(cachedOldLock, writtenAt), false);
});

test('perde a trava quando outra instância gravou depois', () => {
  const writtenAt = 1_000_000;
  assert.equal(shouldYieldTo({ id: 'outra', at: writtenAt + 1_500 }, writtenAt), true);
});

test('leitura sem id ou vazia não tira a posse', () => {
  assert.equal(shouldYieldTo(null, 1), false);
  assert.equal(shouldYieldTo({}, 1), false);
  assert.equal(shouldYieldTo({ at: 10 }, 1), false);
});
