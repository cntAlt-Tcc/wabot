import { getRoomResult } from '../../utils/cupula.js';
import { updateRoom } from '../../rooms.js';
import { applyCupulaKey, canUseRooms, findRoomWithFallback } from '../../utils/salas-helpers.js';
import { logResultado, resultado, roomIdFromText } from '../../utils/salas-messages.js';
import { sendLog } from '../../utils/salas-log.js';
import { quotedText } from '../../utils/message.js';
import { resultIsReady } from '../../utils/salas-result.js';

export default {
  name: 'resultado',
  description: 'Mostra o resultado de uma partida',
  commands: ['resultado', 'result'],
  usage: '{prefix}resultado [sala]',
  handle: async ({ args, message, reply, jid, settings, isAdmin, isOwner }) => {
    const identifier = args[0] || roomIdFromText(quotedText(message));
    if (!identifier) {
      await reply('❌ Use *.resultado [sala]* com o ID da sala ou responda a mensagem da sala.');
      return;
    }
    if (!applyCupulaKey(settings)) {
      await reply('❌ API Key não configurada. Peça ao dono usar *.ffapikey [key]* no privado.');
      return;
    }

    const room = await findRoomWithFallback(identifier);
    if (!room) {
      await reply(`❌ Sala *${identifier}* não está registrada neste bot.`);
      return;
    }
    if (!canUseRooms(room, { jid, isAdmin, isOwner })) {
      await reply('⚠️ Esta sala pertence a outro grupo.');
      return;
    }

    let result;
    try {
      result = await getRoomResult(room.sessionId);
    } catch (error) {
      await reply(`❌ Não foi possível consultar: ${error.message}`);
      return;
    }

    if (result?.unavailable || result?.status === 'unavailable') {
      await reply(`⚠️ Resultado indisponível: ${result?.reason || result?.message || 'a API não liberou o resultado desta sala'}.`);
      return;
    }
    if (!resultIsReady(result)) {
      await reply('⏳ O resultado ainda está sendo processado. Tente de novo em 30 segundos.');
      return;
    }

    await reply(resultado({ room, result }));

    if (!room.loggedEvents?.result) {
      await updateRoom(room.roomId, current => ({
        ...current,
        result,
        loggedEvents: { ...(current.loggedEvents || {}), result: true }
      })).catch(() => {});
      await sendLog(logResultado({ room, result, groupName: room.groupName }));
    }
  }
};
