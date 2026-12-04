import test from 'node:test';
import assert from 'node:assert/strict';
import { createProgressReporter, progressBar } from '../src/utils/progress.js';

test('barra de progresso mostra preenchimento, contagem e porcentagem', () => {
  assert.equal(progressBar(0, 64, 20), '[....................] 0/64 | 0%');
  assert.equal(progressBar(16, 64, 20), '[#####...............] 16/64 | 25%');
  assert.equal(progressBar(64, 64, 20), '[####################] 64/64 | 100%');
  assert.equal(progressBar(5, 0, 20), '[####################] 0/0 | 100%');
});

test('relator só loga a cada 10% e sempre no fim', () => {
  const linhas = [];
  const report = createProgressReporter(64, linha => linhas.push(linha));

  for (let done = 1; done <= 64; done += 1) report(done);

  assert.ok(linhas.length <= 12, `logou demais: ${linhas.length}`);
  assert.match(linhas[0], /1\/64 \| 2%/);
  assert.match(linhas.at(-1), /64\/64 \| 100%/);
});
