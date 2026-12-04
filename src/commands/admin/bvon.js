import { setGreetingEnabled } from '../../utils/greetings.js';

export default {
  name: 'bvon',
  description: 'Liga as mensagens de boas-vindas',
  commands: ['bvon', 'boasvindason'],
  usage: '{prefix}bvon',
  groupOnly: true,
  handle: async ({ groupDoc, reply, isAdmin, isOwner }) => {
    if (!isAdmin && !isOwner) {
      await reply('❌ Somente administradores do grupo podem mudar isso.');
      return;
    }
    await setGreetingEnabled(groupDoc, 'welcome', true);
    await reply('✅ Mensagens de boas-vindas ativadas.');
  }
};
