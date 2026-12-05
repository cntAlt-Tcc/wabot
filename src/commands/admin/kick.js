import { getRoomPlayers, kickPlayer } from '../../utils/cupula.js';
import { findRoom, updateRoom } from '../../rooms.js';
import { normalizePlayers } from '../../rooms-monitor.js';
import { applyCupulaKey, canManageRoom } from '../../utils/salas-helpers.js';
import { jogadorExpulso, logKick } from '../../utils/salas-messages.js';
import { sendLog } from '../../utils/salas-log.js';

export default {
  name: 'kick',
  description: 'Expulsa um jogador de uma sala',
  commands: ['kick', 'expulsar'],
  usage: '{prefix}kick [sala] [uid]',
  handle: async ({ args, reply, jid, identities, pushName, settings, isAdmin, isOwner }) => {
    const [identifier, uid] = args;
    if (!identifier || !uid) {
      await reply('❌ Use *.kick [sala] [uid]*.');
      return;
    }
    if (!applyCupulaKey(settings)) {
      await reply('❌ API Key não configurada. Peça ao dono usar *.ffapikey [key]* no privado.');
      return;
    }

    const room = await findRoom(identifier);
    if (!room) {
      await reply(`❌ Sala *${identifier}* não encontrada.`);
      return;
    }
    if (!canManageRoom(room, { jid, identities, isAdmin, isOwner })) {
      await reply('⚠️ Só o criador da sala ou um administrador pode expulsar.');
      return;
    }

    let response;
    try {
      response = await kickPlayer(room.sessionId, uid);
    } catch (error) {
      await reply(`❌ Não foi possível expulsar: ${error.message}`);
      return;
    }

    const status = response?.status || response?.data?.status;
    if (status !== 'kicked') {
      const reason = response?.message || response?.error || 'a API não confirmou a expulsão';
      await reply(`⚠️ O jogador não foi removido: ${reason}.`);
      return;
    }

    const removed = room.players?.[String(uid)] || null;
    await updateRoom(room.roomId, current => {
      const next = { ...(current.players || {}) };
      delete next[String(uid)];
      return { ...current, players: next };
    }).catch(() => {});

    await reply(jogadorExpulso({ room, player: removed, uid }));
    await sendLog(logKick({ room, player: removed, uid, admin: pushName, groupName: room.groupName }));
  }
};
