import { createRoom, getAccount } from '../../utils/cupula.js';
import { modeName, parseSalaArgs, saveRoom } from '../../rooms.js';
import { trackRoom } from '../../rooms-monitor.js';
import { applyCupulaKey } from '../../utils/salas-helpers.js';
import { logCriacao, modoSemArgumento, salaCriada } from '../../utils/salas-messages.js';
import { sendLog } from '../../utils/salas-log.js';

export default {
  name: 'sala',
  description: 'Cria uma sala de Free Fire pela Cupula API',
  commands: ['sala', 'criarsala'],
  usage: '{prefix}sala [modo] [senha]',
  groupOnly: true,
  handle: async ({ args, reply, prefix, jid, metadata, identities, pushName, settings }) => {
    const parsed = parseSalaArgs(args);
    if (!parsed.ok) {
      await reply(parsed.reason === 'missing' ? modoSemArgumento(prefix) : `❌ ${parsed.message}`);
      return;
    }

    if (!applyCupulaKey(settings)) {
      await reply('❌ API Key não configurada. Peça ao dono usar *.ffapikey [key]* no privado.');
      return;
    }

    const idempotencyKey = `sala-${jid}-${identities?.number || 'anon'}-${Math.floor(Date.now() / 60_000)}`;
    let created;
    try {
      created = await createRoom({
        modo: parsed.mode,
        senha: parsed.password,
        autoStartMin: settings.cupulaAutoStartMin,
        name: `By ${settings.botName || 'WaBot'} Team`,
        idempotencyKey
      });
    } catch (error) {
      await reply(`❌ Não foi possível criar a sala: ${error.message}`);
      return;
    }

    const data = created?.data || created || {};
    const roomId = String(data.room_id || data.roomId || data.id || '').trim();
    if (!roomId) {
      await reply('❌ A API respondeu sem o ID da sala. Tente novamente.');
      return;
    }

    const room = {
      roomId,
      sessionId: String(data.session_id || data.sessionId || roomId),
      password: parsed.password,
      mode: parsed.mode,
      creatorJid: identities?.jid || null,
      creatorNumber: identities?.number || null,
      creatorName: pushName || null,
      groupJid: jid,
      groupName: metadata?.subject || null,
      createdAt: new Date().toISOString(),
      state: data.status || 'waiting',
      players: {},
      loggedEvents: { created: true }
    };

    await saveRoom(room).catch(() => {});
    trackRoom(room);

    await reply(salaCriada({ room, mode: modeName(parsed.mode) }));

    const account = await getAccount().catch(() => null);
    const credits = account?.unlimited ? 'Ilimitado' : account?.credits ?? account?.balance;
    await sendLog(logCriacao({ room, user: pushName, groupName: metadata?.subject, credits }));
  }
};
