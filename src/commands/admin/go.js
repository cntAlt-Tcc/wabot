import { getRoomPlayers, getRoomState, startRoom } from '../../utils/cupula.js';
import { stateLabel, updateRoom } from '../../rooms.js';
import { untrackRoom } from '../../rooms-monitor.js';
import { applyCupulaKey, canManageRoom, findRoomWithFallback } from '../../utils/salas-helpers.js';
import { logPartida, partidaIniciada, roomIdFromText } from '../../utils/salas-messages.js';
import { sendLog } from '../../utils/salas-log.js';
import { quotedText } from '../../utils/message.js';
import logger from '../../logger.js';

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

    const room = await findRoomWithFallback(identifier);
    if (!room) {
      await reply(`❌ Sala *${identifier}* não está registrada neste bot.\nCrie com *.sala [modo] [senha]* para poder iniciar.`);
      return;
    }
    if (!canManageRoom(room, { jid, identities, isAdmin, isOwner })) {
      await reply('⚠️ Só o criador da sala ou um administrador do grupo de origem pode iniciar.');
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

    logger.info(`go: iniciando sala ${room.roomId} (session ${room.sessionId}, estado ${room.state})`);
    try {
      await startRoom(room.sessionId, { idempotencyKey: `go-${room.roomId}-${Date.now()}` });
    } catch (error) {
      logger.warn(`go: falha ao iniciar ${room.roomId} (${error.status || 'sem status'}): ${error.message}`);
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
