import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCommands, commandsByScope, SCOPES } from '../src/commands.js';

const registry = await loadCommands();

test('carrega os comandos sem nenhum erro de módulo', () => {
  assert.deepEqual(registry.errors, []);
  assert.ok(registry.list.length >= 20, `esperava pelo menos 20 comandos, veio ${registry.list.length}`);
});

test('todo comando tem nome, descrição, uso e handler', () => {
  for (const entry of registry.list) {
    assert.ok(entry.name, 'nome vazio');
    assert.ok(entry.description.length > 0, `${entry.name} sem descrição`);
    assert.ok(entry.usage.length > 0, `${entry.name} sem uso`);
    assert.equal(typeof entry.handle, 'function', `${entry.name} sem handle`);
  }
});

test('escopos são válidos e vêm das pastas', () => {
  for (const entry of registry.list) {
    assert.ok(SCOPES.includes(entry.scope), `escopo inválido em ${entry.name}: ${entry.scope}`);
  }
  const grouped = commandsByScope(registry);
  assert.ok(grouped.member.length > 0);
  assert.ok(grouped.admin.length > 0);
  assert.ok(grouped.owner.length > 0);
});

test('aliases não se repetem e são minúsculos', () => {
  const seen = new Set();
  for (const entry of registry.list) {
    for (const alias of entry.aliases) {
      assert.equal(alias, alias.toLowerCase());
      assert.equal(seen.has(alias), false, `alias duplicado: ${alias}`);
      seen.add(alias);
    }
  }
});

test('comandos essenciais existem', () => {
  for (const name of [
    'menu', 'ping', 'id', 'antilink', 'ban', 'welcome', 'setprefix', 'logout',
    'stats', 'fotomenu', 'hidetag', 'link', 'setgroupname', 'setgroupdesc',
    'poll', 'groupmode', 'warn', 'unwarn', 'warns', 'autoreply',
    'figu', 'figu-semsom', 'toimage', 'smeme', 'flipsticker', 'qr', 'setgrouppic', 'resetlink', 'add', 'autoread',
    'block', 'unblock', 'groups', 'welcomeimage', 'leaveimage',
    'removewelcomeimage', 'removeleaveimage'
  ]) {
    assert.ok(registry.byName.has(name), `faltou o comando ${name}`);
  }
});

test('getRegistry devolve sempre o mesmo registro (memoizado)', async () => {
  const { getRegistry } = await import('../src/commands.js');
  const primeiro = await getRegistry();
  const segundo = await getRegistry();
  assert.equal(primeiro, segundo);
});

test('só comando de mídia está marcado como demorado (reação ⏱️)', () => {
  for (const name of ['figu', 'figu-semsom', 'smeme', 'toimage', 'flipsticker', 'revelar']) {
    assert.equal(registry.byName.get(name)?.slow, true, `${name} devia ser slow`);
  }
  for (const name of ['menu', 'ping', 'id', 'sorteio', 'tagall', 'warns']) {
    assert.equal(registry.byName.get(name)?.slow, false, `${name} não devia ser slow`);
  }
});
