export default {
  name: 'setgroupname',
  description: 'Altera o nome do grupo',
  commands: ['setgroupname', 'nomegrupo'],
  usage: '{prefix}setgroupname [nome]',
  groupOnly: true,
  handle: async ({ reply, socket, jid, fullArgs, isBotAdmin, prefix }) => {
    const name = fullArgs.trim();
    if (!name || name.length > 100) {
      await reply(`❌ Informe um nome de grupo com até 100 caracteres.\nExemplo: *${prefix}setgroupname Minha comunidade*`);
      return;
    }
    if (!isBotAdmin) {
      await reply('❌ Preciso ser administrador para alterar o nome do grupo.');
      return;
    }
    await socket.groupUpdateSubject(jid, name);
    await reply('✅ Nome do grupo atualizado.');
  }
};
