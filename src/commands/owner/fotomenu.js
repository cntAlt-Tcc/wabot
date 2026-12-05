import { downloadMediaFromMessage } from '../../utils/media.js';
import { IMAGE_KINDS, removeImage, saveImage } from '../../utils/images.js';

// Nome digitado → tipo de imagem. Cada menu tem a sua.
const TIPOS = {
  menu: 'menu',
  principal: 'menu',
  membro: 'menumemb',
  membros: 'menumemb',
  menumemb: 'menumemb',
  adm: 'menuadm',
  admin: 'menuadm',
  menuadm: 'menuadm',
  dono: 'menudono',
  owner: 'menudono',
  menudono: 'menudono',
  sala: 'menusalas',
  salas: 'menusalas',
  menusalas: 'menusalas',
  boasvindas: 'welcome',
  welcome: 'welcome',
  saida: 'leave',
  leave: 'leave'
};

const ROTULO = {
  menu: 'menu principal',
  menumemb: 'menu de membros',
  menuadm: 'menu de admin',
  menudono: 'menu do dono',
  menusalas: 'menu de salas',
  welcome: 'boas-vindas',
  leave: 'saída'
};

export function resolveKind(args = []) {
  const words = args.map(word => String(word).toLowerCase());
  const off = words.includes('off') || words.includes('remover');
  const kind = words.map(word => TIPOS[word]).find(Boolean) || null;
  return { kind, off };
}

export default {
  name: 'fotomenu',
  description: 'Define a imagem de cada menu',
  commands: ['fotomenu', 'menufoto', 'fotomenus'],
  usage: '{prefix}fotomenu [menu|membros|admin|dono|salas] (marcando uma imagem)',
  slow: true,
  handle: async ({ message, reply, args }) => {
    const { kind, off } = resolveKind(args);

    if (!kind) {
      await reply([
        '🖼️ *FOTO DOS MENUS*',
        '',
        `Tipos: ${IMAGE_KINDS.map(item => `*_${item}_*`).join(', ')}`,
        '',
        'Marque uma imagem e use, por exemplo: *fotomenu salas*',
        'Para remover: *fotomenu off salas*'
      ].join('\n'));
      return;
    }

    if (off) {
      await removeImage(kind);
      await reply(`✅ Imagem do ${ROTULO[kind]} removida.`);
      return;
    }

    const { buffer, mimeType } = await downloadMediaFromMessage(message, ['image']);
    await saveImage(kind, buffer, mimeType);
    await reply(`✅ Imagem do ${ROTULO[kind]} salva no armazenamento remoto.`);
  }
};
