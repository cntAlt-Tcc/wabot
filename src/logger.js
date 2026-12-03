import storage from './storage.js';

const MAX_LINES = 500;
const MAX_REMOTE_BYTES = 256 * 1024;
const REMOTE_FLUSH_MS = 15_000;

const lines = [];
let sequence = 0;
const subscribers = new Set();
let remoteDirty = false;
let remoteTimer;
let remoteWrite;

function stamp() {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

function push(level, message) {
  const text = typeof message === 'string' ? message : JSON.stringify(message);
  // `seq` é o cursor do painel: com `at` (milissegundos) linhas do mesmo
  // instante se perdiam ou repetiam.
  const line = { seq: (sequence += 1), at: Date.now(), level, message: text };
  lines.push(line);
  if (lines.length > MAX_LINES) lines.splice(0, lines.length - MAX_LINES);

  const formatted = `[${stamp()}] [${level.toUpperCase()}] ${text}`;
  if (level === 'error') console.error(formatted);
  else if (level === 'warn') console.warn(formatted);
  else console.log(formatted);

  for (const fn of subscribers) {
    try {
      fn(line);
    } catch {
      // um assinante quebrado não pode derrubar o log
    }
  }

  remoteDirty = true;
  scheduleRemoteFlush();
}

async function flushRemote() {
  if (!remoteDirty) return;
  remoteDirty = false;
  const payload = lines.map(line => `[${new Date(line.at).toISOString()}] [${line.level.toUpperCase()}] ${line.message}`).join('\n');
  const clipped = payload.length > MAX_REMOTE_BYTES ? payload.slice(-MAX_REMOTE_BYTES) : payload;
  remoteWrite = storage.writeFile('logs/bot.log', clipped);
  try {
    await remoteWrite;
  } catch (error) {
    remoteDirty = true;
    scheduleRemoteFlush();
    console.warn(`Falha ao gravar log remoto: ${error.message}`);
  }
}

function scheduleRemoteFlush() {
  if (remoteTimer) return;
  remoteTimer = setTimeout(() => {
    remoteTimer = undefined;
    flushRemote().catch(() => {});
  }, REMOTE_FLUSH_MS);
  remoteTimer.unref?.();
}

const logger = {
  info: message => push('info', message),
  success: message => push('success', message),
  warn: message => push('warn', message),
  error: message => push('error', message),
  history(limit = MAX_LINES) {
    return lines.slice(-limit);
  },
  subscribe(fn) {
    subscribers.add(fn);
    return () => subscribers.delete(fn);
  },
  flush: flushRemote
};

export { logger };
export default logger;
