import storage from '../storage.js';
import logger from '../logger.js';

const DEFAULT_FLUSH_DELAY_MS = 500;
const registry = new Set();
const MAX_RETRY_DELAY_MS = 30_000;

/**
 * Documento JSON remoto com cache em memória e gravação serializada.
 *
 * Ler o armazenamento dentro do handler de mensagem estouraria o tempo de
 * resposta do WhatsApp, então `read()` vem do cache. `update()` aplica a mudança
 * na memória na hora e persiste em segundo plano; uma falha mantém o documento
 * sujo e repete com backoff, para uma queda do host não perder a alteração.
 */
export function createDocument(name, defaultFactory, {
  store = storage,
  flushDelayMs = DEFAULT_FLUSH_DELAY_MS,
  log = logger,
  now = () => Date.now()
} = {}) {
  let cache;
  let loaded = false;
  let dirty = false;
  let timer;
  let chain = Promise.resolve();
  let retryDelay = flushDelayMs;
  let lastFlushAt = 0;
  let flushError = null;

  function defaults() {
    return typeof defaultFactory === 'function' ? defaultFactory() : structuredClone(defaultFactory);
  }

  async function read() {
    if (loaded) return cache;
    const stored = await store.readJsonDocument(name, defaults());
    cache = stored && typeof stored === 'object' ? stored : defaults();
    loaded = true;
    return cache;
  }

  async function update(mutator) {
    const current = await read();
    const result = mutator(current);
    dirty = true;
    schedule();
    return result === undefined ? current : result;
  }

  function schedule(delay = flushDelayMs) {
    if (timer) return;
    timer = setTimeout(() => {
      timer = undefined;
      flush().catch(() => {});
    }, delay);
    timer.unref?.();
  }

  function flush() {
    if (!dirty || !loaded) return chain;
    dirty = false;
    const snapshot = cache;
    chain = chain.then(async () => {
      try {
        await store.writeJsonDocument(name, snapshot);
        retryDelay = flushDelayMs;
        lastFlushAt = now();
        flushError = null;
      } catch (error) {
        flushError = error;
        dirty = true;
        log.warn(`Falha ao gravar ${name}: ${error.message}`);
        retryDelay = Math.min(Math.max(retryDelay * 2, flushDelayMs), MAX_RETRY_DELAY_MS);
        schedule(retryDelay);
      }
    });
    return chain;
  }

  async function flushNow() {
    if (timer) {
      clearTimeout(timer);
      timer = undefined;
    }
    await flush();
    if (flushError) throw flushError;
  }

  function info() {
    return { name, loaded, dirty, lastFlushAt };
  }

  const document = { read, update, flush, flushNow, info, get isDirty() { return dirty; } };
  registry.add(document);
  return document;
}

export async function flushAllDocuments() {
  return Promise.allSettled([...registry].map(document => document.flush()));
}

/** Documento por grupo, um arquivo remoto para cada um (evita disputa entre grupos). */
export function createGroupDocument(groupId) {
  const safe = String(groupId).replace(/[^a-zA-Z0-9_-]/g, '-');
  return createDocument(`groups/${safe}.json`, () => ({
    antilink: false,
    antilinkAction: 'delete',
    welcome: false,
    welcomeText: '',
    leave: false,
    leaveText: '',
    onlyAdmins: false,
    muted: {},
    warnings: {},
    rules: [],
    antidelete: false,
    antiflood: false,
    floodLimit: 5,
    floodSeconds: 10,
    autoReplyEnabled: false,
    autoReplies: [],
    createdAt: new Date().toISOString()
  }));
}
