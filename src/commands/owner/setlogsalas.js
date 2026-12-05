import { readSettings, updateSettings } from '../../settings.js';
import { card } from '../../utils/salas-messages.js';

export default {
  name: 'setlogsalas',
  description: 'Define o grupo que recebe os logs das salas',
  commands: ['setlogsalas', 'logsalas'],
  usage: '{prefix}setlogsalas [status/off]',
  groupOnly: true,
  handle: async ({ args, reply, jid, metadata, isOwner }) => {
    if (!isOwner) {
      await reply('⚠️ Este comando é exclusivo do dono do bot.');
      return;
    }

    const option = (args[0] || '').toLowerCase();
    if (option === 'status') {
      const settings = await readSettings();
      await reply(card('LOGS DE SALAS', [
        `Grupo: ${settings.cupulaLogGroup || 'não configurado'}`,
        `Status: ${settings.cupulaLogGroup ? 'Ativado' : 'Desativado'}`
      ], 'Consulta concluída.'));
      return;
    }

    if (option === 'off') {
      await updateSettings(current => { current.cupulaLogGroup = ''; });
      await reply(card('LOGS DESATIVADOS', [], 'Nenhum grupo receberá os registros das salas.'));
      return;
    }

    await updateSettings(current => { current.cupulaLogGroup = jid; });
    await reply(card('LOGS CONFIGURADOS', [
      `Grupo: ${metadata?.subject || jid}`,
      'Status: Ativado'
    ], 'Este grupo receberá os registros das salas.'));
  }
};
