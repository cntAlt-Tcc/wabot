export default {
  name: 'welcome',
  description: 'Mensagem de boas-vindas para novos membros',
  commands: ['welcome', 'boasvindas'],
  usage: '{prefix}welcome on|off|set <texto>',
  groupOnly: true,
  handle: async ({ reply, args, fullArgs, groupDoc, prefix }) => {
    const option = (args[0] || '').toLowerCase();
    const current = await groupDoc.read();

    if (option === 'set') {
      const template = fullArgs.replace(/^set\s*/i, '').trim();
      if (!template) {
        await reply(`❌ Envie o texto. Exemplo: *${prefix}welcome set* Olá {nome}, bem-vindo ao {grupo}!`);
        return;
      }
      await groupDoc.update(doc => { doc.welcomeText = template; doc.welcome = true; });
      await reply('✅ Mensagem de boas-vindas salva e ativada.');
      return;
    }

    if (!['on', 'off'].includes(option)) {
      await reply(`👋 Boas-vindas está *${current.welcome ? 'ativado' : 'desativado'}*.\nTexto atual: ${current.welcomeText || '(padrão)'}\nUse *${prefix}welcome on|off|set <texto>*.\nVariáveis: {nome}, {numero}, {grupo}`);
      return;
    }

    const enabled = option === 'on';
    await groupDoc.update(doc => { doc.welcome = enabled; });
    await reply(`${enabled ? '✅ Boas-vindas ativado.' : '🚫 Boas-vindas desativado.'}`);
  }
};
