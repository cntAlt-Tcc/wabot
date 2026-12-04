import { updateSettings } from '../../settings.js';

export default {
  name: 'setdono',
  description: 'Muda o nome do dono que aparece no menu',
  commands: ['setdono', 'setowner'],
  usage: '{prefix}setdono [nome]',
  handle: async ({ reply, fullArgs, prefix }) => {
    const name = fullArgs.trim().slice(0, 40);
    if (!name) {
      await reply(`❌ Use *${prefix}setdono [nome]*.`);
      return;
    }

    await updateSettings(current => { current.ownerName = name; });
    await reply(`✅ O menu agora mostra *By ${name}*.`);
  }
};
