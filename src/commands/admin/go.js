import { getRoomPlayers, getRoomState, startRoom } from '../../utils/cupula.js';
import { findRoom, stateLabel, updateRoom } from '../../rooms.js';
import { untrackRoom } from '../../rooms-monitor.js';
import { applyCupulaKey, canManageRoom } from '../../utils/salas-helpers.js';
import { logPartida, partidaIniciada, roomIdFromText } from '../../utils/salas-messages.js';
import { sendLog } from '../../utils/salas-log.js';
import { quotedText } from '../../utils/message.js';

export default {
  name: 'go',
  description: 'Inicia a partida de uma sala',
  commands: ['go', 'iniciarsala'],
  usage: '{prefix}go [sala]',
  handle: async ({ args, message, reply, jid, identities, pushName, settings, isAdmin, isOwner }) => {
    // `.go` sozinho marcando "SALA CRIADA"/"NOVO JOGADOR" pega o ID do cartão.
    const identifier = args[0] || roomIdFromText(quotedText(message));
    if (!identifier) {
      await reply('❌ Use *.go [sala]* com o ID da sala ou responda a mensagem da sala.');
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
      await reply('⚠️ Só o criador da sala ou um administrador pode iniciar.');
      return;
    }
    if (['started', 'starting'].includes(room.state)) {
      await reply(`⚠️ A sala *${room.roomId}* já está ${stateLabel(room.state).toLowerCase()}.`);
      return;
    }
    if (room.state === 'closed') {
      await reply(`⚠️ A sala *${room.roomId}* está encerrada.`);
      return;
    }

    try {
      await startRoom(room.sessionId, { idempotencyKey: `go-${room.roomId}-${Date.now()}` });
    } catch (error) {
      if (error.status === 409) {
        const state = await getRoomState(room.sessionId).catch(() => null);
        if ((state?.status || state?.state) !== 'started') {
          await reply(`⚠️ A API não confirmou o início (${error.message}). Tente novamente em alguns segundos.`);
          return;
        }
      } else {
        await reply(`❌ Não foi possível iniciar: ${error.message}`);
        return;
      }
    }

    const updated = await updateRoom(room.roomId, current => ({
      ...current,
      state: 'started',
      startedAt: new Date().toISOString()
    })).catch(() => ({ ...room, state: 'started' }));

    const players = await getRoomPlayers(room.sessionId).catch(() => null);
    const total = Array.isArray(players) ? players.length : players?.players?.length ?? 0;

    await reply(partidaIniciada({ room: updated || room }));
    await sendLog(logPartida({ room: updated || room, user: pushName, players: total }));
    if ((updated || room).state === 'closed') untrackRoom(room.roomId);
  }
};
