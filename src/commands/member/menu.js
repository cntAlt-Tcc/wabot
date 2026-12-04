import { menuDetails, renderMenu } from '../../utils/menu.js';
import { getImage } from '../../utils/images.js';

export default {
  name: 'menu',
  description: 'Mostra o menu de comandos do bot',
  commands: ['menu', 'ajuda', 'help'],
  usage: '{prefix}menu',
  handle: async ({ reply, send, message, prefix, settings, pushName }) => {
    const details = menuDetails({ pushName, message });
    const caption = renderMenu({
      botName: settings.botName,
      ownerName: settings.ownerName,
      ...details,
      sections: [],
      navigation: [`${prefix}menudono`, `${prefix}menumemb`, `${prefix}menuadm`]
    });
    const image = await getImage('menu');
    if (image) {
      await send({ image: image.buffer, mimetype: image.mimeType, caption }, { quoted: message });
      return;
    }
    await reply(caption);
  }
};
