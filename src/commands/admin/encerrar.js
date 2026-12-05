import { releaseRoom } from '../../utils/cupula.js';
import { updateRoom } from '../../rooms.js';
import { captureResult, untrackRoom } from '../../rooms-monitor.js';
import { applyCupulaKey, canManageRoom, findRoomWithFallback } from '../../utils/salas-helpers.js';
import { logEncerramento, salaEncerrada } from '../../utils/salas-messages.js';
import { sendLog } from '../../utils/salas-log.js';

export default {
  name: 'encerrar',
  description: 'Encerra e libera uma sala',
  commands: ['encerrar', 'fecharsala'],
  usage: '{prefix}encerrar [sala]',
  handle: async ({ args, reply, jid, identities, pushName, settings, isAdmin, isOwner }) => {
    const identifier = args[0];
    if (!identifier) {
      await reply('❌ Use *.encerrar [sala]* com o ID da sala.');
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
    if (!canManageRoom(room, { jid, identities, isAdmin, isOwner })) {
      await reply('⚠️ Só o criador da sala ou um administrador pode encerrar.');
      return;
    }

    let response;
    try {
      response = await releaseRoom(room.sessionId);
    } catch (error) {
      await reply(`❌ Não foi possível encerrar: ${error.message}`);
      return;
    }

    const ok = response?.ok === true || response?.data?.ok === true;
    if (!ok) {
      await reply(`⚠️ A API não confirmou o encerramento${response?.message ? `: ${response.message}` : '.'}`);
      return;
    }

    const updated = await updateRoom(room.roomId, current => ({
      ...current,
      state: 'closed',
      closedAt: new Date().toISOString()
    })).catch(() => ({ ...room, state: 'closed' }));

    untrackRoom(room.roomId);
    await reply(salaEncerrada({ room: updated || room }));
    // Se a partida já tinha acabado, o placar sai no grupo mesmo no fechamento manual.
    void captureResult(updated || room);
    await sendLog(logEncerramento({ room: updated || room, user: pushName, groupName: room.groupName }));
  }
};
