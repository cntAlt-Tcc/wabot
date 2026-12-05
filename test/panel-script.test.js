import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// Executa o painel.js num DOM falso: qualquer variável fora de escopo vira
// ReferenceError aqui, em vez de derrubar o painel inteiro no navegador.
test('painel.js roda de ponta a ponta e preenche o status', async () => {
  const elements = new Map();
  const element = () => {
    const node = {
      textContent: '', className: '', value: '', checked: false, disabled: false,
      src: '', innerHTML: '', files: [], style: {}, dataset: {},
      scrollTop: 0, clientHeight: 300, scrollHeight: 100,
      children: [], childElementCount: 0, firstChild: null,
      classList: { add() {}, remove() {}, toggle() {} },
      addEventListener() {}, remove() {},
      appendChild(child) {
        node.children.push(child);
        node.childElementCount = node.children.length;
        node.firstChild = node.children[0];
        node.textContent += child.textContent;
      },
      removeChild(child) {
        node.children = node.children.filter(item => item !== child);
        node.childElementCount = node.children.length;
        node.firstChild = node.children[0] || null;
      }
    };
    return node;
  };
  const get = id => {
    if (!elements.has(id)) elements.set(id, element());
    return elements.get(id);
  };

  const status = {
    connection: 'open', uptimeSeconds: 90, connectedAt: Date.now(), me: { id: '5511@s.whatsapp.net' },
    counters: { messagesReceived: 5, messagesSent: 2, commandsRun: 1, reconnects: 0 },
    keepAlive: { pings: 3, lastPingAt: Date.now() }, memoryMb: 120, auth: { registered: true },
    lastError: null, qr: null
  };
  const responses = {
    '/api/status': { ok: true, status, settings: { botName: 'WaBot', prefix: '/', ownerNumbers: [] }, images: {}, storage: {}, qrDataUrl: null },
    '/api/logs': { ok: true, lines: [{ seq: 1, at: Date.now(), level: 'info', message: 'teste' }] }
  };

  const timers = [];
  const previous = {
    document: globalThis.document,
    window: globalThis.window,
    fetch: globalThis.fetch,
    setInterval: globalThis.setInterval,
    setTimeout: globalThis.setTimeout
  };

  globalThis.document = { getElementById: get, createElement: element, addEventListener() {} };
  globalThis.window = { confirm: () => false, location: { reload() {} } };
  globalThis.fetch = async url => ({
    ok: true,
    status: 200,
    json: async () => responses[String(url).split('?')[0]] || { ok: true }
  });
  globalThis.setInterval = callback => { timers.push(callback); return timers.length; };
  globalThis.setTimeout = callback => { void callback; return 0; };

  try {
    const source = await readFile(new URL('../src/web/public/panel.js', import.meta.url), 'utf8');
    assert.doesNotThrow(() => eval(source), 'panel.js precisa rodar sem ReferenceError');
    await new Promise(resolve => setImmediate(resolve));

    assert.equal(get('conn-badge').textContent, 'open');
    assert.equal(get('s-memory').textContent, '120 MB');
    assert.ok(get('logs').textContent.includes('teste'), 'log deve aparecer no painel');
    assert.ok(timers.length >= 2, 'o painel precisa agendar as atualizações');
  } finally {
    Object.assign(globalThis, previous);
  }
});
