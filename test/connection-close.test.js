import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldRetryBadSession } from '../src/connection.js';

test('500 é retentado antes de descartar a sessão', () => {
  assert.equal(shouldRetryBadSession(500, 0), true);
  assert.equal(shouldRetryBadSession(500, 1), true);
  assert.equal(shouldRetryBadSession(500, 2), false);
});

test('outros códigos não entram na retentativa do 500', () => {
  assert.equal(shouldRetryBadSession(401, 0), false);
  assert.equal(shouldRetryBadSession(440, 0), false);
  assert.equal(shouldRetryBadSession(undefined, 0), false);
});
