import { setGreetingEnabled } from '../../utils/greetings.js';

export default {
  name: 'saidaoff',
  description: 'Desliga as mensagens de saída',
  commands: ['saidaoff', 'saidadeoff'],
  usage: '{prefix}saidaoff',
  groupOnly: true,
  handle: async ({ groupDoc, reply, isAdmin, isOwner }) => {
    if (!isAdmin && !isOwner) {
      await reply('❌ Somente administradores do grupo podem mudar isso.');
      return;
    }
    await setGreetingEnabled(groupDoc, 'leave', false);
    await reply('🚫 Mensagens de saída desativadas.');
  }
};
