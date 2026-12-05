import { getRoomPlayers } from '../../utils/cupula.js';
import { findRoom } from '../../rooms.js';
import { normalizePlayers } from '../../rooms-monitor.js';
import { applyCupulaKey, canUseRooms } from '../../utils/salas-helpers.js';
import { listaJogadores } from '../../utils/salas-messages.js';

export default {
  name: 'jogadores',
  description: 'Lista os jogadores de uma sala',
  commands: ['jogadores', 'players'],
  usage: '{prefix}jogadores [sala]',
  handle: async ({ args, reply, jid, settings, isAdmin, isOwner }) => {
    const identifier = args[0];
    if (!identifier) {
      await reply('❌ Use *.jogadores [sala]* com o ID da sala.');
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
    if (!canUseRooms(room, { jid, isAdmin, isOwner })) {
      await reply('⚠️ Esta sala pertence a outro grupo.');
      return;
    }

    try {
      const players = normalizePlayers(await getRoomPlayers(room.sessionId));
      await reply(listaJogadores({ room, players }));
    } catch (error) {
      await reply(`❌ Não foi possível listar: ${error.message}`);
    }
  }
};
