import { menuDetails, renderMainMenu } from '../../utils/menu.js';
import { getImage } from '../../utils/images.js';

export default {
  name: 'menu',
  description: 'Mostra o menu do bot',
  commands: ['menu', 'ajuda', 'help', 'comandos'],
  usage: '{prefix}menu',
  handle: async ({ send, reply, message, prefix, settings, pushName }) => {
    const caption = renderMainMenu({
      botName: settings.botName,
      ownerName: settings.ownerName,
      ...menuDetails({ pushName, message }),
      prefix
    });

    const image = await getImage('menu').catch(() => null);
    if (image) {
      await send({ image: image.buffer, mimetype: image.mimeType, caption }, { quoted: message });
      return;
    }
    await reply(caption);
  }
};
