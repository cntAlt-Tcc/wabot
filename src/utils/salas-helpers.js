import { findRoom } from '../rooms.js';
import { getTrackedRoom } from '../rooms-monitor.js';
import { hasCupulaKey, setCupulaKey } from './cupula.js';

/** A chave vive nas configurações (persistidas na API), não em memória. */
export function applyCupulaKey(settings) {
  setCupulaKey(settings?.cupulaApiKey || '');
  return hasCupulaKey();
}

/**
 * Sala pelo storage; se a leitura falhar (ou vier vazia), usa a cópia que o
 * monitor mantém em memória — é ela que tem os jogadores da sala viva.
 */
export async function findRoomWithFallback(identifier) {
  const stored = await findRoom(identifier).catch(() => null);
  return stored || getTrackedRoom(identifier);
}

export function isRoomCreator(room, context) {
  const number = context?.identities?.number;
  return Boolean(number && room?.creatorNumber === number);
}

/** Só o dono, o criador da sala ou um admin do grupo de origem mexem na sala. */
export function canManageRoom(room, context) {
  if (!room) return false;
  if (context?.isOwner) return true;
  if (room.groupJid !== context?.jid) return false;
  return isRoomCreator(room, context) || Boolean(context?.isAdmin);
}

export function canUseRooms(room, context) {
  if (context?.isOwner) return true;
  return room?.groupJid === context?.jid;
}

export default { applyCupulaKey, findRoomWithFallback, isRoomCreator, canManageRoom, canUseRooms };
