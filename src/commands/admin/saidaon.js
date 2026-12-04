import { setGreetingEnabled } from '../../utils/greetings.js';

export default {
  name: 'saidaon',
  description: 'Liga as mensagens de saída',
  commands: ['saidaon', 'saidaativar'],
  usage: '{prefix}saidaon',
  groupOnly: true,
  handle: async ({ groupDoc, reply, isAdmin, isOwner }) => {
    if (!isAdmin && !isOwner) {
      await reply('❌ Somente administradores do grupo podem mudar isso.');
      return;
    }
    await setGreetingEnabled(groupDoc, 'leave', true);
    await reply('✅ Mensagens de saída ativadas.');
  }
};
