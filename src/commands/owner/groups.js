export default {
  name: 'groups',
  description: 'Lista os grupos em que o bot está',
  commands: ['groups', 'grupos'],
  usage: '{prefix}grupos',
  handle: async ({ reply, socket }) => {
    const groups = await socket.groupFetchAllParticipating();
    const entries = Object.values(groups || {})
      .sort((a, b) => String(a.subject || '').localeCompare(String(b.subject || ''), 'pt-BR'));
    if (!entries.length) {
      await reply('📭 O bot ainda não participa de grupos.');
      return;
    }
    const lines = entries.slice(0, 40).map((group, index) =>
      `${index + 1}. *${group.subject || 'Grupo sem nome'}*\n   ${group.id}\n   ${group.participants?.length || 0} participantes`
    );
    if (entries.length > lines.length) lines.push(`… e mais ${entries.length - lines.length} grupos.`);
    await reply(`👥 *Grupos do bot (${entries.length})*\n\n${lines.join('\n\n')}`);
  }
};
