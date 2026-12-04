import { commandItems, renderMenu } from '../../utils/menu.js';
import { getImage } from '../../utils/images.js';

export default {
  name: 'menu',
  description: 'Mostra o menu de comandos do bot',
  commands: ['menu', 'ajuda', 'help'],
  usage: '{prefix}menu',
  handle: async ({ reply, send, message, prefix, settings, registry, pushName, isAdmin, isOwner }) => {
    const sections = [
      { title: 'MEMBROS', items: commandItems(registry, 'member', prefix) }
    ];
    if (isAdmin || isOwner) {
      sections.push({ title: 'ADMINISTRAÇÃO', items: commandItems(registry, 'admin', prefix) });
    }
    if (isOwner) {
      sections.push({ title: 'DONO', items: commandItems(registry, 'owner', prefix) });
    }

    const caption = renderMenu({
      botName: settings.botName,
      userName: pushName || 'Usuário',
      sections
    });
    const image = await getImage('menu');
    if (image) {
      await send({ image: image.buffer, mimetype: image.mimeType, caption }, { quoted: message });
      return;
    }
    await reply(caption);
  }
};
