import { createDocument } from './utils/document.js';

export const ROOM_MODES = [
  'Apostado Sem Carregamento',
  'Apostado Com Carregamento',
  'Apostado Gelo Infinito',
  'Só Capa',
  'Full UMP e XM8',
  'Gelo + Capa',
  'Soco',
  'Tático',
  'Speed',
  'Granada',
  'Apostado Sem Carregamento M2',
  'Apostado Sem Carregamento M3',
  'Apostado Gelo Infinito M2',
  'Apostado Gelo Infinito M3'
];

export const STATE_LABELS = {
  waiting: 'Aguardando jogadores',
  starting: 'Iniciando',
  started: 'Em andamento',
  closed: 'Encerrada'
};

export const document = createDocument('salas.json', () => ({ rooms: {} }));

export function modeName(modo) {
  const index = Number(modo) - 1;
  return ROOM_MODES[index] || `Modo ${modo}`;
}

const CLOSED_STATES = new Set(['closed', 'finished', 'ended', 'completed', 'released', 'encerrada', 'finalizada', 'done']);
const STARTED_STATES = new Set(['started', 'running', 'in_progress', 'playing', 'em_andamento', 'live']);
const WAITING_STATES = new Set(['waiting', 'open', 'created', 'lobby', 'aguardando']);

/**
 * A API embrulha o estado (`{ data: { status } }`, `{ room: { state } }`) e chama
 * a mesma coisa de `status` ou `state`. Sem desembrulhar, o monitor nunca via a
 * sala fechar e o resultado não saía sozinho.
 */
export function roomStateOf(payload) {
  const body = payload?.data?.room || payload?.data || payload?.room || payload;
  const raw = body?.status ?? body?.state ?? body?.phase ?? body?.room_status;
  if (raw === undefined || raw === null || raw === '') return null;

  const value = String(raw).toLowerCase();
  if (CLOSED_STATES.has(value)) return 'closed';
  if (STARTED_STATES.has(value)) return 'started';
  if (WAITING_STATES.has(value)) return 'waiting';
  if (value === 'starting') return 'starting';
  return null;
}

export function stateLabel(state) {
  return STATE_LABELS[state] || 'Desconhecido';
}

/** Valida os argumentos de `.sala` sem tocar na API. */
export function parseSalaArgs(args = []) {
  const [rawMode, rawPassword] = args;
  const mode = Number(rawMode);
  const password = String(rawPassword || '').trim();

  if (!rawMode || !rawPassword) return { ok: false, reason: 'missing' };
  if (!Number.isInteger(mode) || mode < 1 || mode > ROOM_MODES.length) {
    return { ok: false, reason: 'mode', message: `Modo inválido. Use de 1 a ${ROOM_MODES.length}.` };
  }
  if (!/^\d{1,16}$/.test(password)) {
    return { ok: false, reason: 'password', message: 'A senha deve ter de 1 a 16 dígitos numéricos.' };
  }
  return { ok: true, mode, password };
}

export async function saveRoom(room) {
  await document.update(doc => {
    doc.rooms ||= {};
    doc.rooms[room.roomId] = { ...doc.rooms[room.roomId], ...room };
  });
  return room;
}

export async function readRoom(roomId) {
  const stored = await document.read();
  return stored?.rooms?.[String(roomId)] || null;
}

export async function updateRoom(roomId, mutator) {
  let updated = null;
  await document.update(doc => {
    doc.rooms ||= {};
    const current = doc.rooms[String(roomId)];
    if (!current) return;
    const next = mutator({ ...current }) || current;
    updated = next;
    doc.rooms[String(roomId)] = next;
  });
  return updated;
}

export async function listRooms(filter = {}) {
  const stored = await document.read();
  const rooms = Object.values(stored?.rooms || {});
  return rooms.filter(room => Object.entries(filter).every(([key, value]) => room[key] === value));
}

export async function listOpenRooms() {
  const stored = await document.read();
  return Object.values(stored?.rooms || {}).filter(room => room.state !== 'closed');
}

/** Procura pelo ID público (room_id) e, se não achar, pelo ID interno. */
export async function findRoom(identifier) {
  const id = String(identifier || '').trim();
  if (!id) return null;
  const stored = await document.read();
  const rooms = stored?.rooms || {};
  if (rooms[id]) return rooms[id];
  return Object.values(rooms).find(room => room.sessionId === id) || null;
}

export async function findRoomBySession(sessionId) {
  const stored = await document.read();
  return Object.values(stored?.rooms || {}).find(room => room.sessionId === sessionId) || null;
}

export default {
  ROOM_MODES,
  STATE_LABELS,
  modeName,
  stateLabel,
  roomStateOf,
  parseSalaArgs,
  saveRoom,
  readRoom,
  updateRoom,
  listRooms,
  listOpenRooms,
  findRoom,
  findRoomBySession
};
