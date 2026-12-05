import { getSocket } from './connection.js';
import { getRoomPlayers, getRoomResult, getRoomState } from './utils/cupula.js';
import { listOpenRooms, roomStateOf, updateRoom } from './rooms.js';
import { logJogador, logResultado, novoJogador, resultado } from './utils/salas-messages.js';
import { normalizeResult, resultIsReady } from './utils/salas-result.js';
import { sendLog } from './utils/salas-log.js';
import logger from './logger.js';

const POLL_MS = 5_000;
const STATE_EVERY_TICKS = 6; // ~30s: resultado pode levar de 30 a 90s
const MAX_LOADOUT_WAITS = 3;
const RESULT_TRIES = 8;
const RESULT_RETRY_MS = 15_000;
const tracked = new Map();
let timer = null;
let running = false;

function playerUid(player) {
  return String(player?.uid || player?.player_uid || player?.id || '').trim();
}

export function normalizePlayers(response) {
  const list = Array.isArray(response) ? response : response?.players || response?.data?.players || [];
  return list.map(player => ({ ...player, uid: playerUid(player) })).filter(player => player.uid);
}

export function trackRoom(room) {
  if (!room?.sessionId || room.state === 'closed') return;
  const existing = tracked.get(room.roomId);
  tracked.set(room.roomId, {
    room,
    waits: existing?.waits || new Map(),
    ticks: existing?.ticks || 0,
    resultLogged: Boolean(room.result && room.loggedEvents?.result)
  });
  start();
}

export function untrackRoom(roomId) {
  tracked.delete(String(roomId));
}

/** Sala viva em memória: serve quando a leitura do storage falha. */
export function getTrackedRoom(identifier) {
  const id = String(identifier || '').trim();
  if (!id) return null;
  for (const entry of tracked.values()) {
    if (String(entry.room.roomId) === id || String(entry.room.sessionId) === id) return entry.room;
  }
  return null;
}

export function trackedRooms() {
  return [...tracked.values()].map(entry => entry.room.roomId);
}

export async function startRoomMonitor() {
  const rooms = await listOpenRooms().catch(error => {
    logger.warn(`Falha ao carregar salas abertas: ${error.message}`);
    return [];
  });
  for (const room of rooms) trackRoom(room);
  start();
}

function start() {
  if (timer) return;
  timer = setInterval(() => { tick().catch(error => logger.warn(`Monitor de salas: ${error.message}`)); }, POLL_MS);
  timer.unref?.();
}

async function tick() {
  if (running || !tracked.size) return;
  running = true;
  try {
    const sock = getSocket();
    if (!sock?.user) return;
    for (const entry of [...tracked.values()]) {
      await pollRoom(entry, sock);
      await new Promise(resolve => setTimeout(resolve, 400));
    }
  } finally {
    running = false;
  }
}

async function pollRoom(entry) {
  const room = entry.room;
  try {
    entry.ticks += 1;
    const players = normalizePlayers(await getRoomPlayers(room.sessionId));
    const known = room.players || {};
    const ready = [];

    for (const player of players) {
      if (known[player.uid]) continue;
      const waiting = entry.waits.get(player.uid) || 0;
      if (player.loadout?.status === 'pending' && waiting < MAX_LOADOUT_WAITS) {
        entry.waits.set(player.uid, waiting + 1);
        continue;
      }
      entry.waits.delete(player.uid);
      ready.push(player);
    }

    if (ready.length) {
      const merged = { ...known };
      for (const player of ready) merged[player.uid] = player;
      room.players = merged;
      const saved = await updateRoom(room.roomId, current => ({
        ...current,
        players: merged,
        playerCount: players.length
      })).catch(() => null);
      if (saved) entry.room = saved;

      for (const player of ready) {
        await notifyPlayer(entry.room, player, players.length);
      }
    }

    if (entry.ticks % STATE_EVERY_TICKS === 0) {
      await syncState(entry);
      // API que não avisa "closed" mas libera o placar: fecha pelo resultado.
      await checkFinishedResult(entry);
    }
  } catch (error) {
    if (error.status === 404) {
      untrackRoom(room.roomId);
      logger.warn(`Sala ${room.roomId} não existe mais na API: monitor encerrado.`);
      return;
    }
    logger.warn(`Monitor da sala ${room.roomId}: ${error.message}`);
  }
}

async function syncState(entry) {
  const room = entry.room;
  const state = await getRoomState(room.sessionId).catch(() => null);
  const nextState = roomStateOf(state);
  if (!nextState || nextState === room.state) return;

  // Na largada a API passa a preencher time e slot: guarda os valores novos.
  const players = nextState === 'started'
    ? normalizePlayers(await getRoomPlayers(room.sessionId).catch(() => []))
    : null;

  const saved = await updateRoom(room.roomId, current => ({
    ...current,
    state: nextState,
    ...(players?.length
      ? { players: { ...(current.players || {}), ...Object.fromEntries(players.map(player => [player.uid, player])) } }
      : {})
  })).catch(() => null);
  if (saved) entry.room = saved;

  if (nextState === 'closed') {
    untrackRoom(room.roomId);
    // O resultado demora: busca em segundo plano sem travar as outras salas.
    void captureResult(entry.room);
  }
}

/**
 * Fecha a sala com o resultado no grupo de origem. A API pode levar de 30 a 90s
 * para liberar, então tenta de novo em vez de desistir na primeira consulta.
 */
/** Encerra pelo placar quando a API nunca marca a sala como fechada. */
async function checkFinishedResult(entry) {
  const room = entry.room;
  if (room.state !== 'started' || room.loggedEvents?.result) return;
  const result = await getRoomResult(room.sessionId).catch(() => null);
  if (!normalizeResult(result).finished) return;
  untrackRoom(room.roomId);
  await finishRoom(room, result);
}

export async function captureResult(room) {
  if (room.loggedEvents?.result) return;

  for (let attempt = 1; attempt <= RESULT_TRIES; attempt += 1) {
    const result = await getRoomResult(room.sessionId).catch(() => null);
    if (resultIsReady(result)) {
      await finishRoom(room, result);
      return;
    }
    if (attempt < RESULT_TRIES) await new Promise(resolve => setTimeout(resolve, RESULT_RETRY_MS));
  }
  logger.warn(`Sala ${room.roomId}: a API não liberou o resultado em ${RESULT_TRIES} tentativas.`);
}

async function finishRoom(room, result) {
  const saved = await updateRoom(room.roomId, current => ({
    ...current,
    state: 'closed',
    result,
    loggedEvents: { ...(current.loggedEvents || {}), result: true }
  })).catch(() => null);
  const finalRoom = saved || room;

  const sock = getSocket();
  if (sock?.user && finalRoom.groupJid) {
    await sock.sendMessage(finalRoom.groupJid, { text: resultado({ room: finalRoom, result }) }).catch(error => {
      logger.warn(`Falha ao mandar o resultado da sala ${finalRoom.roomId} no grupo: ${error.message}`);
    });
  }
  await sendLog(logResultado({ room: finalRoom, result }));
}

async function notifyPlayer(room, player, total) {
  const sock = getSocket();
  if (!sock?.user) return;

  const text = novoJogador({ player, room, total });
  try {
    await sock.sendMessage(room.groupJid, { text });
  } catch (error) {
    logger.warn(`Falha ao avisar o grupo ${room.groupJid} sobre ${player.uid}: ${error.message}`);
  }

  await sendLog(logJogador({ room, player, total }));
}

export default { trackRoom, untrackRoom, getTrackedRoom, startRoomMonitor, captureResult, normalizePlayers, trackedRooms };
