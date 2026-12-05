import { jidNormalizedUser } from 'baileys';
import { getSocket, authStats } from '../connection.js';
import { getRegistry } from '../commands.js';
import { getStatus } from '../runtime.js';
import { instanceInfo } from '../utils/instance.js';
import { ffmpegInfo } from '../utils/video-sticker.js';
import { storageStatus, ROOT as STORAGE_ROOT } from '../storage.js';
import logger from '../logger.js';

const GROUPS_TTL_MS = 60_000;
const groupsCache = { at: 0, data: null, error: null };

function normalizeNumber(value) {
  return String(value || '').replace(/\D/g, '');
}

/** Donos configurados, com o primeiro marcado como principal. */
export function buildOwners(settings) {
  const numbers = (settings?.ownerNumbers || []).map(normalizeNumber).filter(Boolean);
  return numbers.map((number, index) => ({
    number,
    display: number.length > 10 ? `+${number.slice(0, 2)} ${number.slice(2, 4)} ${number.slice(4)}` : number,
    principal: index === 0,
    label: index === 0 ? settings?.ownerName || 'Dono principal' : 'Dono'
  }));
}

function isParticipantAdmin(participant) {
  return participant?.admin === 'admin' || participant?.admin === 'superadmin';
}

function botIsAdmin(group, meId) {
  const normalized = meId ? jidNormalizedUser(meId) : null;
  if (!normalized) return false;
  return (group.participants || []).some(participant => (
    jidNormalizedUser(participant.id) === normalized && isParticipantAdmin(participant)
  ));
}

function describeGroup(jid, group, meId) {
  const participants = group.participants || [];
  const admins = participants.filter(isParticipantAdmin).length;
  const creation = Number(group.creation) || 0;
  return {
    jid,
    name: group.subject || jid.split('@')[0],
    participants: participants.length,
    admins,
    botIsAdmin: botIsAdmin(group, meId),
    onlyAdmins: Boolean(group.announce),
    creation,
    ageSeconds: creation ? Math.max(0, Math.floor(Date.now() / 1000) - creation) : null
  };
}

/** Grupos em que o bot está; a consulta ao WhatsApp é cara, então fica em cache. */
export async function listGroups({ force = false } = {}) {
  if (!force && groupsCache.data && Date.now() - groupsCache.at < GROUPS_TTL_MS) {
    return { available: true, list: groupsCache.data, error: groupsCache.error, cached: true };
  }

  const socket = getSocket();
  if (!socket?.groupFetchAllParticipating) {
    return { available: false, list: [], error: 'bot não está conectado', cached: false };
  }

  try {
    const participating = await socket.groupFetchAllParticipating();
    const meId = socket.user?.id || socket.user?.lid || null;
    const list = Object.entries(participating || {})
      .map(([jid, group]) => describeGroup(jid, group, meId))
      .sort((a, b) => b.participants - a.participants);

    groupsCache.at = Date.now();
    groupsCache.data = list;
    groupsCache.error = null;
    return { available: true, list, error: null, cached: false };
  } catch (error) {
    groupsCache.error = error.message;
    logger.warn(`Painel: falha ao listar grupos (${error.message})`);
    return { available: false, list: groupsCache.data || [], error: error.message, cached: false };
  }
}

export function invalidateGroupsCache() {
  groupsCache.at = 0;
  groupsCache.data = null;
  groupsCache.error = null;
}

export async function buildDiagnostics() {
  const status = getStatus();
  const session = await authStats().catch(() => null);
  const registry = await getRegistry().catch(() => null);
  const memory = process.memoryUsage();
  const ffmpeg = ffmpegInfo();

  return {
    node: process.version,
    platform: `${process.platform}/${process.arch}`,
    pid: process.pid,
    uptimeSeconds: status.uptimeSeconds,
    memoryMb: status.memoryMb,
    heapUsedMb: Math.round(memory.heapUsed / 1024 / 1024),
    rssMb: Math.round(memory.rss / 1024 / 1024),
    ffmpeg,
    commands: registry
      ? { total: registry.list.length, errors: registry.errors.length }
      : { total: null, errors: null },
    session: session || null,
    instance: instanceInfo(),
    storage: {
      root: STORAGE_ROOT,
      urlForm: storageStatus.urlForm ?? null,
      layout: storageStatus.layout ?? null,
      maxBytes: storageStatus.maxBytes ?? null,
      writes: storageStatus.writes ?? 0,
      lastError: storageStatus.lastError ?? null
    },
    render: {
      instanceId: process.env.RENDER_INSTANCE_ID || null,
      serviceName: process.env.RENDER_SERVICE_NAME || null,
      region: process.env.RENDER_REGION || null
    }
  };
}

export default { buildOwners, listGroups, invalidateGroupsCache, buildDiagnostics };
