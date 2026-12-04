export default {
  name: 'welcome',
  description: 'Configura mensagens de entrada e saída do grupo',
  commands: ['welcome', 'boasvindas'],
  usage: '{prefix}welcome on|off|set <texto> ou {prefix}welcome saida on|off|set <texto>',
  groupOnly: true,
  handle: async ({ reply, args, fullArgs, groupDoc, prefix }) => {
    const isLeave = ['saida', 'leave'].includes((args[0] || '').toLowerCase());
    const option = (args[isLeave ? 1 : 0] || '').toLowerCase();
    const current = await groupDoc.read();

    if (option === 'set') {
      const template = fullArgs.replace(/^(saida|leave)\s+/i, '').replace(/^set\s*/i, '').trim();
      if (!template) {
        await reply(`❌ Envie o texto. Exemplo: *${prefix}welcome${isLeave ? ' saida' : ''} set* Olá {nome}, ${isLeave ? 'até mais' : 'bem-vindo'} ao {grupo}!`);
        return;
      }
      await groupDoc.update(doc => {
        doc[isLeave ? 'leaveText' : 'welcomeText'] = template;
        doc[isLeave ? 'leave' : 'welcome'] = true;
      });
      await reply(`✅ Mensagem de ${isLeave ? 'saída' : 'boas-vindas'} salva e ativada.`);
      return;
    }

    if (!['on', 'off'].includes(option)) {
      const key = isLeave ? 'leave' : 'welcome';
      const textKey = isLeave ? 'leaveText' : 'welcomeText';
      const title = isLeave ? 'Saída' : 'Boas-vindas';
      await reply(`👋 ${title} está *${current[key] ? 'ativada' : 'desativada'}*.\nTexto atual: ${current[textKey] || '(padrão)'}\nUse *${prefix}welcome${isLeave ? ' saida' : ''} on|off|set <texto>*.\nVariáveis: {nome}, {numero}, {grupo}`);
      return;
    }

    const enabled = option === 'on';
    await groupDoc.update(doc => { doc[isLeave ? 'leave' : 'welcome'] = enabled; });
    await reply(`${enabled ? '✅' : '🚫'} Mensagem de ${isLeave ? 'saída' : 'boas-vindas'} ${enabled ? 'ativada' : 'desativada'}.`);
  }
};
