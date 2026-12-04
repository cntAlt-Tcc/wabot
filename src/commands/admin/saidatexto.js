import { setGreetingText } from '../../utils/greetings.js';

export default {
  name: 'saidatexto',
  description: 'Define o texto de saída',
  commands: ['saidatexto'],
  usage: '{prefix}saidatexto [texto]',
  groupOnly: true,
  handle: async ({ groupDoc, reply, fullArgs, prefix, isAdmin, isOwner }) => {
    if (!isAdmin && !isOwner) {
      await reply('❌ Somente administradores do grupo podem mudar isso.');
      return;
    }

    const template = fullArgs.trim();
    if (!template) {
      await reply(`❌ Use *${prefix}saidatexto [texto]*.\nVariáveis: {nome}, {numero}, {grupo}`);
      return;
    }

    await setGreetingText(groupDoc, 'leave', template);
    await reply('✅ Texto de saída salvo e ativado.');
  }
};
