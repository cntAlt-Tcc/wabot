function normalized(value) {
  return value.trim().toLocaleLowerCase('pt-BR');
}

export default {
  name: 'autoreply',
  description: 'Configura respostas automáticas para frases exatas no grupo',
  commands: ['autoreply', 'respostaauto'],
  usage: '{prefix}autoreply on|off|list|add <gatilho> | <resposta>|remove <gatilho>',
  groupOnly: true,
  handle: async ({ reply, args, fullArgs, groupDoc, prefix }) => {
    const action = (args[0] || '').toLowerCase();
    const settings = await groupDoc.read();
    const replies = Array.isArray(settings.autoReplies) ? settings.autoReplies : [];

    if (action === 'on' || action === 'off') {
      await groupDoc.update(doc => { doc.autoReplyEnabled = action === 'on'; });
      await reply(action === 'on' ? '✅ Respostas automáticas ativadas.' : '🚫 Respostas automáticas desativadas.');
      return;
    }

    if (action === 'list') {
      if (!replies.length) {
        await reply(`📭 Nenhuma resposta cadastrada.\nUse *${prefix}autoreply add gatilho | resposta*.`);
        return;
      }
      await reply([
        `💬 Respostas automáticas (${settings.autoReplyEnabled ? 'ativadas' : 'desativadas'}):`,
        ...replies.map(item => `• ${item.trigger} → ${item.response}`)
      ].join('\n'));
      return;
    }

    if (action === 'add') {
      const match = fullArgs.match(/^add\s+(.+?)\s*\|\s*(.+)$/is);
      if (!match) {
        await reply(`❌ Formato: *${prefix}autoreply add gatilho | resposta*`);
        return;
      }
      const trigger = match[1].trim();
      const response = match[2].trim();
      if (trigger.length > 100 || response.length > 500) {
        await reply('❌ O gatilho pode ter até 100 caracteres e a resposta até 500.');
        return;
      }
      if (replies.some(item => normalized(item.trigger) === normalized(trigger))) {
        await reply('❌ Esse gatilho já está cadastrado. Remova-o antes de adicionar outro.');
        return;
      }
      if (replies.length >= 20) {
        await reply('❌ O limite deste grupo é de 20 respostas automáticas.');
        return;
      }
      await groupDoc.update(doc => {
        doc.autoReplies = [...(Array.isArray(doc.autoReplies) ? doc.autoReplies : []), { trigger, response }];
      });
      await reply(`✅ Resposta automática cadastrada para: *${trigger}*`);
      return;
    }

    if (action === 'remove') {
      const trigger = fullArgs.replace(/^remove\s*/i, '').trim();
      if (!trigger) {
        await reply(`❌ Informe o gatilho. Exemplo: *${prefix}autoreply remove oi*`);
        return;
      }
      const updated = replies.filter(item => normalized(item.trigger) !== normalized(trigger));
      if (updated.length === replies.length) {
        await reply('❌ Não encontrei esse gatilho.');
        return;
      }
      await groupDoc.update(doc => { doc.autoReplies = updated; });
      await reply(`✅ Resposta automática removida: *${trigger}*`);
      return;
    }

    await reply(`💬 Respostas automáticas estão *${settings.autoReplyEnabled ? 'ativadas' : 'desativadas'}*.\nUse *${prefix}autoreply on|off|list* ou *${prefix}autoreply add gatilho | resposta*.`);
  }
};
