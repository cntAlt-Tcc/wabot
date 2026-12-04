import { allSections, menuDetails, renderMenu } from '../../utils/menu.js';
import { getImage } from '../../utils/images.js';

export default {
  name: 'menu',
  description: 'Mostra todos os comandos do bot',
  commands: ['menu', 'ajuda', 'help', 'comandos'],
  usage: '{prefix}menu',
  handle: async ({ send, reply, message, prefix, settings, registry, pushName }) => {
    const caption = renderMenu({
      botName: settings.botName,
      ownerName: settings.ownerName,
      ...menuDetails({ pushName, message }),
      prefix,
      totalCommands: registry.list.length,
      sections: allSections(registry, prefix)
    });

    const image = await getImage('menu').catch(() => null);
    if (image) {
      await send({ image: image.buffer, mimetype: image.mimeType, caption }, { quoted: message });
      return;
    }
    await reply(caption);
  }
};
