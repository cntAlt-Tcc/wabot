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
      handlers: {},
      addEventListener(type, handler) { node.handlers[type] = handler; },
      remove() {},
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
    connection: 'open', uptimeSeconds: 90, connectedAt: Date.now(), me: { id: '5511@s.whatsapp.net', number: '5511999999999', name: 'Bot' },
    counters: { messagesReceived: 5, messagesSent: 2, commandsRun: 1, reconnects: 0 },
    keepAlive: { pings: 3, lastPingAt: Date.now() }, memoryMb: 120, auth: { registered: true },
    lastError: null, qr: null, hourly: [{ label: '04h', in: 1, out: 1, total: 2 }]
  };
  const responses = {
    '/api/overview': {
      ok: true,
      status,
      settings: { botName: 'WaBot', prefix: '/', ownerNumbers: ['5511999999999'] },
      images: {},
      owners: [{ number: '5511999999999', display: '+55 11 999999999', principal: true, label: 'Dono principal' }],
      groups: { available: true, list: [{ jid: '1@g.us', name: 'Grupo teste', participants: 3, admins: 1, botIsAdmin: true, ageSeconds: 3600 }] },
      diagnostics: { node: 'v22', platform: 'linux/x64', rssMb: 100, heapUsedMb: 40, ffmpeg: { ok: true, version: 'ffmpeg 7' }, commands: { total: 83, errors: 0 }, instance: { id: 'abc12345', owner: true }, storage: { urlForm: 'query', maxBytes: 58982 } },
      storage: {},
      qrDataUrl: null
    },
    '/api/logs': { ok: true, lines: [{ seq: 1, at: Date.now(), level: 'info', message: 'teste' }] },
    '/api/messages': {
      ok: true,
      me: { number: '5511999999999', name: 'Bot' },
      connection: 'open',
      messages: [
        { seq: 1, at: Date.now() - 60000, chatJid: '1@g.us', chatName: 'Grupo teste', isGroup: true, fromMe: false, fromName: 'Ana', text: 'bom dia!', kind: 'texto' },
        { seq: 2, at: Date.now(), chatJid: '1@g.us', chatName: 'Grupo teste', isGroup: true, fromMe: true, fromName: 'Bot', text: 'Bom dia, Ana!', kind: 'texto' }
      ]
    }
  };

  const timers = [];
  const previous = {
    document: globalThis.document,
    window: globalThis.window,
    fetch: globalThis.fetch,
    setInterval: globalThis.setInterval,
    setTimeout: globalThis.setTimeout
  };

  const documentElement = element();
  globalThis.document = {
    getElementById: get,
    createElement: element,
    addEventListener() {},
    querySelectorAll: () => [],
    body: element(),
    documentElement
  };
  const stored = {};
  globalThis.localStorage = {
    getItem: key => (key in stored ? stored[key] : null),
    setItem: (key, value) => { stored[key] = String(value); },
    removeItem: key => { delete stored[key]; }
  };
  globalThis.window = { confirm: () => false, location: { reload() {} }, addEventListener() {} };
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
    assert.equal(get('kpi-groups').textContent, '1');
    assert.ok(get('owners-body').innerHTML.includes('5511999999999'), 'donos aparecem na tabela');
    assert.ok(get('groups-body').innerHTML.includes('Grupo teste'), 'grupos aparecem na tabela');
    assert.ok(get('chart-bars').innerHTML.includes('bar-col'), 'gráfico é montado');
    assert.ok(get('logs').textContent.includes('teste'), 'log deve aparecer no painel');

    // Chat estilo WhatsApp com as últimas mensagens.
    const chat = get('chat-body').innerHTML;
    assert.ok(chat.includes('bom dia!'), 'mensagem recebida aparece no chat');
    assert.ok(chat.includes('wa-row out'), 'mensagem do bot fica alinhada à direita');
    assert.ok(chat.includes('Grupo teste · Ana'), 'bolha mostra grupo e autor');
    assert.equal(get('chat-count').textContent, '2');
    assert.ok(timers.length >= 2, 'o painel precisa agendar as atualizações');

    // Tema: o botão alterna claro/escuro e grava a escolha para a próxima visita.
    assert.equal(documentElement.dataset.theme, 'light');
    const themeToggle = get('theme-toggle');
    themeToggle.handlers.click();
    assert.equal(documentElement.dataset.theme, 'dark');
    assert.equal(globalThis.localStorage.getItem('wabot-theme'), 'dark');
    assert.equal(get('theme-label').textContent, 'Tema claro');
    assert.equal(get('theme-icon').textContent, '☀');
    themeToggle.handlers.click();
    assert.equal(documentElement.dataset.theme, 'light');
    assert.equal(get('theme-icon').textContent, '☾');
  } finally {
    Object.assign(globalThis, previous);
  }
});
