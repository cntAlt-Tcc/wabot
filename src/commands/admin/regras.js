export default {
  name: 'regras',
  description: 'Gerencia as regras do grupo',
  commands: ['regras', 'regra', 'rules'],
  usage: '{prefix}regras | add <texto> | del <n> | limpar',
  groupOnly: true,
  handle: async ({ reply, args, fullArgs, groupDoc, prefix }) => {
    const action = (args[0] || '').toLowerCase();
    const doc = await groupDoc.read();
    const rules = doc.rules || [];

    if (action === 'add' || action === 'adicionar') {
      const text = fullArgs.replace(/^(add|adicionar)\s*/i, '').trim();
      if (!text) {
        await reply(`❌ Escreva a regra.\nExemplo: *${prefix}regras add Proibido links*`);
        return;
      }
      await groupDoc.update(current => {
        current.rules = [...(current.rules || []), text].slice(0, 30);
      });
      await reply(`✅ Regra ${rules.length + 1} adicionada.`);
      return;
    }

    if (action === 'del' || action === 'remover') {
      const index = Number(args[1]) - 1;
      if (!Number.isInteger(index) || index < 0 || index >= rules.length) {
        await reply(`❌ Informe o número da regra (1 a ${rules.length || 0}).`);
        return;
      }
      await groupDoc.update(current => {
        current.rules = (current.rules || []).filter((_, position) => position !== index);
      });
      await reply('✅ Regra removida.');
      return;
    }

    if (action === 'limpar' || action === 'clear') {
      await groupDoc.update(current => { current.rules = []; });
      await reply('✅ Todas as regras foram apagadas.');
      return;
    }

    if (!rules.length) {
      await reply(`📜 Nenhuma regra cadastrada.\nUse *${prefix}regras add <texto>*.`);
      return;
    }

    await reply([
      '📜 *REGRAS DO GRUPO*',
      '',
      ...rules.map((rule, index) => `${index + 1}. ${rule}`)
    ].join('\n'));
  }
};
