import { getRoomState } from '../../utils/cupula.js';
import { findRoom, updateRoom } from '../../rooms.js';
import { applyCupulaKey, canUseRooms, isRoomCreator } from '../../utils/salas-helpers.js';
import { statusSala } from '../../utils/salas-messages.js';

export default {
  name: 'statussala',
  description: 'Mostra o estado atual de uma sala',
  commands: ['statussala', 'statusala'],
  usage: '{prefix}statussala [sala]',
  handle: async ({ args, reply, jid, identities, settings, isAdmin, isOwner }) => {
    const identifier = args[0];
    if (!identifier) {
      await reply('❌ Use *.statussala [sala]* com o ID da sala.');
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
    if (!canUseRooms(room, { jid, isAdmin, isOwner }) && !isRoomCreator(room, { identities })) {
      await reply('⚠️ Esta sala pertence a outro grupo.');
      return;
    }

    let state;
    try {
      state = await getRoomState(room.sessionId);
    } catch (error) {
      await reply(`❌ Não foi possível consultar: ${error.message}`);
      return;
    }

    const status = state?.status || state?.state || room.state;
    const players = state?.players ?? state?.player_count ?? state?.playerCount ?? 0;
    const spectators = state?.spectators ?? 0;
    if (status && status !== room.state) {
      await updateRoom(room.roomId, current => ({ ...current, state: status })).catch(() => {});
    }

    await reply(statusSala({ room: { ...room, state: status }, players, spectators }));
  }
};
