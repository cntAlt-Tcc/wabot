export default {
  name: 'setgroupdesc',
  description: 'Altera a descrição do grupo',
  commands: ['setgroupdesc', 'descgrupo'],
  usage: '{prefix}setgroupdesc <descrição>',
  groupOnly: true,
  handle: async ({ reply, socket, jid, fullArgs, isBotAdmin, prefix }) => {
    const description = fullArgs.trim();
    if (!description || description.length > 2048) {
      await reply(`❌ Informe uma descrição com até 2.048 caracteres.\nExemplo: *${prefix}setgroupdesc Grupo da comunidade*`);
      return;
    }
    if (!isBotAdmin) {
      await reply('❌ Preciso ser administrador para alterar a descrição do grupo.');
      return;
    }
    await socket.groupUpdateDescription(jid, description);
    await reply('✅ Descrição do grupo atualizada.');
  }
};
