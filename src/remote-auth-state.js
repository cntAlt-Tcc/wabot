import { BufferJSON, initAuthCreds, proto } from 'baileys';
import storage from './storage.js';

const DEFAULT_FLUSH_DELAY_MS = 700;
const MAX_RETRY_DELAY_MS = 30_000;

/**
 * Estado de autenticação do Baileys persistido na API de armazenamento (v$ync).
 *
 * O disco do Render é efêmero, então `useMultiFileAuthState` perderia a sessão a
 * cada deploy/restart. Aqui as credenciais e as chaves ficam em memória e são
 * gravadas em segundo plano (agrupadas), porque o `keys.set` do Baileys dispara
 * dezenas de vezes por lote de mensagens e não pode virar uma requisição HTTP
 * por chave.
 */
export function createRemoteAuthState({
  read,
  write,
  remove,
  folder = 'auth',
  flushDelayMs = DEFAULT_FLUSH_DELAY_MS,
  onError = () => {},
  now = () => Date.now()
} = {}) {
  const credsPath = `${folder}/creds.json`;
  const keysPath = type => `${folder}/keys/${type}.json`;

  const categories = new Map();
  const loaded = new Set();
  const dirty = new Set();
  let creds;
  let credsDirty = false;
  let flushTimer;
  let flushing;
  let retryDelay = flushDelayMs;

  async function readDoc(path, fallback) {
    const raw = await read(path);
    if (raw === null || raw === undefined || raw === '') return fallback;
    if (typeof raw === 'string') {
      try {
        return JSON.parse(raw, BufferJSON.reviver);
      } catch {
        return fallback;
      }
    }
    return raw;
  }

  async function loadCategory(type) {
    if (loaded.has(type)) return categories.get(type) || {};
    const doc = await readDoc(keysPath(type), {});
    const normalized = doc && typeof doc === 'object' && !Array.isArray(doc) ? doc : {};
    categories.set(type, normalized);
    loaded.add(type);
    return normalized;
  }

  async function flush() {
    if (flushing) return flushing;
    // O `finally` precisa estar FORA do corpo: com nada sujo o corpo termina
    // antes da atribuição e zerava `flushing` cedo, deixando a promise resolvida
    // presa ali — depois disso todo flush virava no-op e nada mais era gravado.
    const run = (async () => {
      try {
        if (credsDirty) {
          credsDirty = false;
          try {
            await write(credsPath, JSON.stringify(creds, BufferJSON.replacer));
          } catch (error) {
            credsDirty = true;
            throw error;
          }
        }

        for (const type of [...dirty]) {
          dirty.delete(type);
          try {
            await write(keysPath(type), JSON.stringify(categories.get(type) || {}, BufferJSON.replacer));
          } catch (error) {
            dirty.add(type);
            throw error;
          }
        }
        retryDelay = flushDelayMs;
        // Uma chave marcada suja durante as requisições desta rodada não pode
        // ficar esperando o próximo saveCreds para ir para a API.
        if (credsDirty || dirty.size) schedule(flushDelayMs);
      } catch (error) {
        // Mantém o documento sujo e repete com backoff: uma queda do host não
        // pode descartar silenciosamente uma chave de sessão.
        onError(error);
        retryDelay = Math.min(Math.max(retryDelay * 2, flushDelayMs), MAX_RETRY_DELAY_MS);
        schedule(retryDelay);
        throw error;
      }
    })();
    flushing = run.finally(() => {
      flushing = undefined;
    });
    return flushing.catch(() => {});
  }

  function schedule(delay = flushDelayMs) {
    if (flushTimer) return;
    flushTimer = setTimeout(() => {
      flushTimer = undefined;
      flush().catch(() => {});
    }, delay);
    flushTimer.unref?.();
  }

  async function init() {
    const stored = await readDoc(credsPath, null);
    creds = stored || initAuthCreds();
    return creds;
  }

  return {
    async getState() {
      if (!creds) await init();
      return {
        creds,
        keys: {
          get: async (type, ids) => {
            const doc = await loadCategory(type);
            const data = {};
            for (const id of ids) {
              let value = doc[id];
              if (value === undefined) value = null;
              if (type === 'app-state-sync-key' && value) {
                value = proto.Message.AppStateSyncKeyData.fromObject(value);
              }
              data[id] = value;
            }
            return data;
          },
          set: async data => {
            for (const type of Object.keys(data)) {
              const doc = await loadCategory(type);
              for (const id of Object.keys(data[type])) {
                const value = data[type][id];
                if (value === null || value === undefined) delete doc[id];
                else doc[id] = value;
              }
              dirty.add(type);
            }
            schedule();
          }
        }
      };
    },
    async saveCreds() {
      credsDirty = true;
      // Credenciais sem espera: um SIGKILL no meio do debounce custa a sessão
      // inteira (o deploy do Render não avisa antes de matar o processo).
      schedule(0);
    },
    async flushNow() {
      if (flushTimer) {
        clearTimeout(flushTimer);
        flushTimer = undefined;
      }
      // Uma gravação já em curso não inclui o que ficou sujo depois que ela
      // começou: repete até não sobrar nada (limite evita laço infinito).
      for (let attempt = 0; attempt < 3; attempt += 1) {
        await flush();
        if (!credsDirty && !dirty.size) break;
      }
    },
    /** Confere na API o que realmente ficou gravado (o disco do Render engana). */
    async verify() {
      try {
        const raw = await read(credsPath);
        if (!raw) return { ok: false, registered: false, me: null, bytes: 0, error: 'creds.json não encontrado' };
        const text = typeof raw === 'string' ? raw : JSON.stringify(raw);
        const parsed = typeof raw === 'string' ? JSON.parse(raw, BufferJSON.reviver) : raw;
        return {
          ok: true,
          registered: Boolean(parsed?.registered),
          me: parsed?.me?.id || null,
          bytes: text.length,
          error: null
        };
      } catch (error) {
        return { ok: false, registered: false, me: null, bytes: 0, error: error.message };
      }
    },
    async clear() {
      if (flushTimer) {
        clearTimeout(flushTimer);
        flushTimer = undefined;
      }
      const previousCategories = [...loaded];
      categories.clear();
      loaded.clear();
      dirty.clear();
      creds = initAuthCreds();
      credsDirty = false;
      await Promise.all([
        remove(`${folder}/keys`).catch(() => {}),
        remove(credsPath).catch(() => {})
      ]);

      // O DELETE pode responder OK sem apagar o arquivo (depende da forma de
      // URL que o host aceitou) e a leitura de conferência pode não enxergar o
      // mesmo arquivo que a conexão enxerga. Gravar credenciais novas é o único
      // caminho que sai limpo nos dois casos: sem isso o próximo boot recarrega
      // a sessão morta e o bot volta no 401 em loop, sem parear outro número.
      await Promise.all([
        write(credsPath, JSON.stringify(creds, BufferJSON.replacer)).catch(error => onError(error)),
        ...previousCategories.map(type => write(keysPath(type), '{}').catch(error => onError(error)))
      ]);
    },
    async stats() {
      return {
        keysLoaded: loaded.size,
        dirty: dirty.size + (credsDirty ? 1 : 0),
        hasCreds: Boolean(creds?.me),
        registered: Boolean(creds?.registered),
        at: now()
      };
    }
  };
}

/** Instância real, ligada à API de armazenamento. */
export function createStorageAuthState(options = {}) {
  return createRemoteAuthState({
    read: path => storage.readFile(path).catch(error => {
      if (error.message.includes('(404)')) return null;
      throw error;
    }),
    write: (path, content) => storage.writeFile(path, content),
    remove: path => storage.deleteFile(path),
    ...options
  });
}
