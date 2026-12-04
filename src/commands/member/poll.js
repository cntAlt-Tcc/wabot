export default {
  name: 'poll',
  description: 'Cria uma enquete nativa do WhatsApp',
  commands: ['poll', 'enquete'],
  usage: '{prefix}poll Pergunta | Opção 1 | Opção 2',
  handle: async ({ reply, send, message, fullArgs, prefix }) => {
    const [question, ...rawOptions] = fullArgs.split('|').map(value => value.trim());
    const options = rawOptions.filter(Boolean);
    if (!question || options.length < 2 || options.length > 12) {
      await reply(`❌ Informe uma pergunta e de 2 a 12 opções, separadas por |.\nExemplo: *${prefix}poll Qual horário? | 18h | 20h*`);
      return;
    }
    if (question.length > 255 || options.some(option => option.length > 100)) {
      await reply('❌ A pergunta pode ter até 255 caracteres e cada opção até 100.');
      return;
    }

    await send({
      poll: {
        name: question,
        values: options,
        selectableCount: 1
      }
    }, { quoted: message });
  }
};
