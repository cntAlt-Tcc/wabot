import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCommand, checkPermission, dispatchCommand } from '../src/dispatch.js';

const silentLogger = { error: () => {}, info: () => {}, warn: () => {} };

function context(overrides = {}) {
  const replies = [];
  return {
    replies,
    prefix: '/',
    isGroup: false,
    isAdmin: false,
    isOwner: false,
    reply: async message => { replies.push(message); },
    ...overrides
  };
}

function registryWith(entries) {
  const byAlias = new Map();
  for (const entry of entries) {
    for (const alias of entry.aliases) byAlias.set(alias, entry);
  }
  return { list: entries, byAlias, byName: new Map(entries.map(entry => [entry.name, entry])) };
}

const entry = (name, scope, handler = async () => {}, extra = {}) => ({
  name,
  aliases: [name],
  scope,
  description: '',
  handle: handler,
  ...extra
});

test('parseCommand separa alias e argumentos', () => {
  assert.deepEqual(parseCommand('/ping a b', '/'), { alias: 'ping', args: ['a', 'b'], fullArgs: 'a b' });
});

test('parseCommand devolve null para mensagem comum ou só o prefixo', () => {
  assert.equal(parseCommand('oi tudo bem', '/'), null);
  assert.equal(parseCommand('/', '/'), null);
  assert.equal(parseCommand('', '/'), null);
});

test('comando de membro é permitido para qualquer um', () => {
  const result = checkPermission(entry('ping', 'member'), context());
  assert.equal(result.allowed, true);
});

test('comando de dono é bloqueado para quem não é dono', () => {
  const result = checkPermission(entry('restart', 'owner'), context());
  assert.equal(result.allowed, false);
  assert.match(result.reason, /dono/);
});

test('comando de admin exige grupo e cargo de admin', () => {
  const command = entry('ban', 'admin');
  assert.equal(checkPermission(command, context({ isGroup: false })).allowed, false);
  assert.equal(checkPermission(command, context({ isGroup: true, isAdmin: false })).allowed, false);
  assert.equal(checkPermission(command, context({ isGroup: true, isAdmin: true })).allowed, true);
});

test('dono pode usar comando de admin em qualquer grupo', () => {
  assert.equal(checkPermission(entry('ban', 'admin'), context({ isGroup: true, isOwner: true })).allowed, true);
});

test('groupOnly bloqueia uso em conversa privada', () => {
  assert.equal(checkPermission({ ...entry('x', 'member'), groupOnly: true }, context()).allowed, false);
});

test('dispatch devolve null quando o alias não existe', async () => {
  const result = await dispatchCommand({
    text: '/naoexiste',
    registry: registryWith([entry('ping', 'member')]),
    context: context(),
    logger: silentLogger
  });
  assert.equal(result, null);
});

test('dispatch executa o handler com args e fullArgs', async () => {
  const received = [];
  const result = await dispatchCommand({
    text: '/ping 1 2',
    registry: registryWith([entry('ping', 'member', async ctx => { received.push(ctx.args, ctx.fullArgs); })]),
    context: context(),
    logger: silentLogger
  });

  assert.equal(result.command, 'ping');
  assert.deepEqual(received, [['1', '2'], '1 2']);
});

test('dispatch avisa quando falta permissão e não executa', async () => {
  let executed = false;
  const ctx = context();
  const result = await dispatchCommand({
    text: '/restart',
    registry: registryWith([entry('restart', 'owner', async () => { executed = true; })]),
    context: ctx,
    logger: silentLogger
  });

  assert.equal(executed, false);
  assert.equal(result.allowed, false);
  assert.equal(ctx.replies.length, 1);
});

test('erro no handler vira resposta amigável', async () => {
  const ctx = context();
  const result = await dispatchCommand({
    text: '/quebra',
    registry: registryWith([entry('quebra', 'member', async () => { throw new Error('falhou de propósito'); })]),
    context: ctx,
    logger: silentLogger
  });

  assert.ok(result.error);
  assert.match(ctx.replies[0], /falhou de propósito/);
});

function reactingContext() {
  const reactions = [];
  const ctx = context({ react: async emoji => { reactions.push(emoji); }, result: { failed: false, warning: false } });
  return { ctx, reactions };
}

test('comando demorado reage ⏱️ e depois ✅', async () => {
  const { ctx, reactions } = reactingContext();
  await dispatchCommand({
    text: '/figu',
    registry: registryWith([entry('figu', 'member', async () => {}, { slow: true })]),
    context: ctx,
    logger: silentLogger
  });

  assert.deepEqual(reactions, ['⏱️', '✅']);
});

test('comando rápido não reage nada', async () => {
  const { ctx, reactions } = reactingContext();
  await dispatchCommand({
    text: '/menu',
    registry: registryWith([entry('menu', 'member')]),
    context: ctx,
    logger: silentLogger
  });

  assert.deepEqual(reactions, []);
});

test('comando demorado que quebra troca a reação por ⚠️', async () => {
  const { ctx, reactions } = reactingContext();
  await dispatchCommand({
    text: '/figu',
    registry: registryWith([
      entry('figu', 'member', async () => { throw new Error('deu ruim'); }, { slow: true })
    ]),
    context: ctx,
    logger: silentLogger
  });

  assert.deepEqual(reactions, ['⏱️', '⚠️']);
});

test('comando demorado sem permissão também reage ⚠️', async () => {
  const { ctx, reactions } = reactingContext();
  await dispatchCommand({
    text: '/restart',
    registry: registryWith([entry('restart', 'owner', async () => {}, { slow: true })]),
    context: ctx,
    logger: silentLogger
  });

  assert.deepEqual(reactions, ['⏱️', '⚠️']);
});

test('comando rápido que quebra não reage', async () => {
  const { ctx, reactions } = reactingContext();
  await dispatchCommand({
    text: '/quebra',
    registry: registryWith([entry('quebra', 'member', async () => { throw new Error('deu ruim'); })]),
    context: ctx,
    logger: silentLogger
  });

  assert.deepEqual(reactions, []);
});

test('mensagem que não é comando não reage', async () => {
  const { ctx, reactions } = reactingContext();
  const result = await dispatchCommand({
    text: 'bom dia',
    registry: registryWith([entry('menu', 'member')]),
    context: ctx,
    logger: silentLogger
  });

  assert.equal(result, null);
  assert.deepEqual(reactions, []);
});

test('falha ao reagir não impede o comando de rodar', async () => {
  let executed = false;
  const ctx = context({ react: async () => { throw new Error('sem reação'); } });
  const result = await dispatchCommand({
    text: '/figu',
    registry: registryWith([entry('figu', 'member', async () => { executed = true; }, { slow: true })]),
    context: ctx,
    logger: silentLogger
  });

  assert.equal(executed, true);
  assert.equal(result.allowed, true);
});

test('comando demorado que responde com fail() reage ❌', async () => {
  const { ctx, reactions } = reactingContext();
  ctx.fail = async message => { ctx.result.failed = true; await ctx.reply(message); };

  await dispatchCommand({
    text: '/figu',
    registry: registryWith([
      entry('figu', 'member', async context => { await context.fail('❌ Não achei mídia.'); }, { slow: true })
    ]),
    context: ctx,
    logger: silentLogger
  });

  assert.deepEqual(reactions, ['⏱️', '❌']);
});

test('comando demorado que responde com warn() reage ⚠️', async () => {
  const { ctx, reactions } = reactingContext();
  ctx.warn = async message => { ctx.result.warning = true; await ctx.reply(message); };

  await dispatchCommand({
    text: '/figu',
    registry: registryWith([
      entry('figu', 'member', async context => { await context.warn('⚠️ saiu pela metade'); }, { slow: true })
    ]),
    context: ctx,
    logger: silentLogger
  });

  assert.deepEqual(reactions, ['⏱️', '⚠️']);
});

test('fail() em comando rápido não reage nada', async () => {
  const { ctx, reactions } = reactingContext();
  ctx.fail = async message => { ctx.result.failed = true; await ctx.reply(message); };

  await dispatchCommand({
    text: '/menu',
    registry: registryWith([
      entry('menu', 'member', async context => { await context.fail('❌ deu ruim'); })
    ]),
    context: ctx,
    logger: silentLogger
  });

  assert.deepEqual(reactions, []);
});
