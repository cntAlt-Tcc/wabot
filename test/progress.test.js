import test from 'node:test';
import assert from 'node:assert/strict';
import { createProgressReporter, progressBar, progressText, startProgress } from '../src/utils/progress.js';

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

// ---------------------------------------------------------------------------
// Caixa de progresso da figurinha

test('caixa mostra título, passo, contador e barra de 22', () => {
  const zero = progressText({ title: 'Criando Fig Com Áudio', step: 'Baixando vídeo', percent: 0 });
  assert.match(zero, /_Criando Fig Com Áudio_/);
  assert.match(zero, /Baixando vídeo \[ 000\/100 \]/);
  assert.ok(zero.includes('░'.repeat(22)));

  const half = progressText({ title: 't', step: 's', percent: 50 });
  assert.ok(half.includes(`${'█'.repeat(11)}${'░'.repeat(11)}`));
  assert.match(half, /\[ 050\/100 \]/);

  assert.match(progressText({ title: 't', step: 's', percent: 100 }), /\[ 100\/100 \]/);
});

test('startProgress envia uma vez e edita só quando o percentual muda', async () => {
  const sends = [];
  const socket = {
    sendMessage: async (jid, content) => {
      sends.push({ jid, content });
      return { key: { id: 'msg1' } };
    }
  };

  const progress = await startProgress(socket, '123@g.us', 'Criando Figurinha');
  await progress.update(10, 'Baixando vídeo');
  await progress.update(25, 'Vídeo recebido');
  await progress.update(25, 'Vídeo recebido');
  await progress.close('✅ Figurinha pronta');

  assert.equal(sends.length, 3);
  assert.equal(sends[0].content.edit, undefined);
  assert.deepEqual(sends[1].content.edit, { id: 'msg1' });
  assert.match(sends[1].content.text, /\[ 025\/100 \]/);
  assert.match(sends[1].content.text, /Vídeo recebido/);
  assert.match(sends[2].content.text, /\[ 100\/100 \]/);
  assert.match(sends[2].content.text, /Figurinha pronta/);
});

test('startProgress não derruba o comando quando o envio falha', async () => {
  const socket = { sendMessage: async () => { throw new Error('sem conexão'); } };
  const progress = await startProgress(socket, 'x', 't');
  assert.equal(progress.key, null);
  await progress.update(50, 'nada');
});
