import { setGreetingEnabled } from '../../utils/greetings.js';

export default {
  name: 'bvoff',
  description: 'Desliga as mensagens de boas-vindas',
  commands: ['bvoff', 'boasvindasoff'],
  usage: '{prefix}bvoff',
  groupOnly: true,
  handle: async ({ groupDoc, reply, isAdmin, isOwner }) => {
    if (!isAdmin && !isOwner) {
      await reply('❌ Somente administradores do grupo podem mudar isso.');
      return;
    }
    await setGreetingEnabled(groupDoc, 'welcome', false);
    await reply('🚫 Mensagens de boas-vindas desativadas.');
  }
};
