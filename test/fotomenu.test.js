import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveKind } from '../src/commands/owner/fotomenu.js';

test('cada menu tem o seu tipo de imagem', () => {
  assert.equal(resolveKind(['menu']).kind, 'menu');
  assert.equal(resolveKind(['membros']).kind, 'menumemb');
  assert.equal(resolveKind(['admin']).kind, 'menuadm');
  assert.equal(resolveKind(['dono']).kind, 'menudono');
  assert.equal(resolveKind(['salas']).kind, 'menusalas');
});

test('off remove a imagem do tipo indicado', () => {
  assert.deepEqual(resolveKind(['off', 'salas']), { kind: 'menusalas', off: true });
  assert.deepEqual(resolveKind(['remover', 'menu']), { kind: 'menu', off: true });
});

test('tipo desconhecido mostra a lista em vez de trocar a imagem errada', () => {
  assert.deepEqual(resolveKind(['qualquer']), { kind: null, off: false });
  assert.deepEqual(resolveKind([]), { kind: null, off: false });
});
