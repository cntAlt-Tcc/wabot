const startedAt = Date.now();

const runtime = {
  startedAt,
  connection: 'offline',
  qr: null,
  qrUpdatedAt: 0,
  pairingCode: null,
  pairingNumber: null,
  pairingAt: 0,
  me: null,
  lastError: null,
  lastErrorAt: 0,
  connectedAt: 0,
  lastMessageAt: 0,
  counters: {
    messagesReceived: 0,
    messagesSent: 0,
    commandsRun: 0,
    reconnects: 0
  },
  keepAlive: {
    lastPingAt: 0,
    pings: 0
  },
  auth: {
    keysLoaded: 0,
    dirty: 0,
    hasCreds: false,
    registered: false,
    // O que a API realmente guardou depois do último pareamento.
    savedRegistered: false,
    savedNumber: null,
    savedBytes: 0,
    savedAt: 0,
    savedError: null
  }
};

function setConnection(state, error) {
  runtime.connection = state;
  if (state === 'open') {
    runtime.connectedAt = Date.now();
    runtime.qr = null;
    runtime.pairingCode = null;
    runtime.lastError = null;
  }
  if (error) {
    runtime.lastError = error.message || String(error);
    runtime.lastErrorAt = Date.now();
  }
}

function setQr(qr) {
  runtime.qr = qr;
  runtime.qrUpdatedAt = Date.now();
  runtime.connection = 'qr';
}

function setPairing(code, number) {
  runtime.pairingCode = code;
  runtime.pairingNumber = number;
  runtime.pairingAt = Date.now();
}

function setMe(me) {
  runtime.me = me;
}

function countMessage(direction) {
  if (direction === 'in') {
    runtime.counters.messagesReceived += 1;
    runtime.lastMessageAt = Date.now();
  } else {
    runtime.counters.messagesSent += 1;
  }
}

function countCommand() {
  runtime.counters.commandsRun += 1;
}

function countReconnect() {
  runtime.counters.reconnects += 1;
}

function notePing() {
  runtime.keepAlive.lastPingAt = Date.now();
  runtime.keepAlive.pings += 1;
}

function setAuth(stats) {
  runtime.auth = { ...runtime.auth, ...stats };
}

function uptimeSeconds() {
  return Math.floor((Date.now() - runtime.startedAt) / 1000);
}

function getStatus() {
  const memory = process.memoryUsage();
  return {
    connection: runtime.connection,
    uptimeSeconds: uptimeSeconds(),
    connectedAt: runtime.connectedAt || null,
    me: runtime.me,
    qr: runtime.connection === 'qr' ? runtime.qr : null,
    qrUpdatedAt: runtime.qrUpdatedAt,
    pairingCode: runtime.pairingCode,
    pairingNumber: runtime.pairingNumber,
    pairingAt: runtime.pairingAt,
    lastError: runtime.lastError,
    lastErrorAt: runtime.lastErrorAt || null,
    lastMessageAt: runtime.lastMessageAt || null,
    counters: { ...runtime.counters },
    keepAlive: { ...runtime.keepAlive },
    auth: { ...runtime.auth },
    memoryMb: Math.round(memory.rss / 1024 / 1024),
    node: process.version
  };
}

export {
  runtime,
  setConnection,
  setQr,
  setPairing,
  setMe,
  countMessage,
  countCommand,
  countReconnect,
  notePing,
  setAuth,
  getStatus,
  uptimeSeconds
};
export default runtime;
