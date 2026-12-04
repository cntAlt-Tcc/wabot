import { setGreetingText } from '../../utils/greetings.js';

export default {
  name: 'bvtexto',
  description: 'Define o texto de boas-vindas',
  commands: ['bvtexto'],
  usage: '{prefix}bvtexto [texto]',
  groupOnly: true,
  handle: async ({ groupDoc, reply, fullArgs, prefix, isAdmin, isOwner }) => {
    if (!isAdmin && !isOwner) {
      await reply('❌ Somente administradores do grupo podem mudar isso.');
      return;
    }

    const template = fullArgs.trim();
    if (!template) {
      await reply(`❌ Use *${prefix}bvtexto [texto]*.\nVariáveis: {nome}, {numero}, {grupo}`);
      return;
    }

    await setGreetingText(groupDoc, 'welcome', template);
    await reply('✅ Texto de boas-vindas salvo e ativado.');
  }
};
