import { createSticker } from '../../utils/media.js';
import { downloadMedia, pickMedia, sendAudioSticker, sendSplit } from '../../utils/sticker-audio.js';
import { hasAudioStream, mediaDuration, toOpusOgg, toStickerWebp } from '../../utils/video-sticker.js';
import logger from '../../logger.js';

/**
 * O que fazer com a mídia recebida. Vídeo só vira figurinha com som quando tem
 * áudio e o usuário não pediu a versão silenciosa.
 */
export function stickerPlan({ kind, forceSilent = false, hasAudio = false }) {
  if (kind === 'image') return 'static';
  if (kind === 'audio') return 'audio';
  if (kind === 'sticker') return 'forward';
  return !forceSilent && hasAudio ? 'video-sound' : 'video-silent';
}

export async function runSticker({ socket, jid, message, reply, send, fail = reply, warn = reply, forceSilent = false }) {
  const found = pickMedia(message);
  if (!found) {
    await fail('❌ Não achei mídia. Mande a foto/vídeo com o comando na legenda ou marque a mídia.');
    return;
  }

  let buffer;
  try {
    buffer = await downloadMedia(found);
    logger.info(`figu: ${found.type} baixado (${Math.round(buffer.length / 1024)} KB)`);
  } catch (error) {
    await fail(`❌ Não foi possível baixar a mídia: ${error.message}`);
    return;
  }

  const kind = found.type === 'document' ? 'video' : found.type;
  const hasAudio = kind === 'video' ? await hasAudioStream(buffer).catch(() => false) : false;
  const plan = stickerPlan({ kind, forceSilent, hasAudio });
  logger.info(`figu: ${found.type} → ${plan}${forceSilent ? ' (sem som pedido)' : ''}`);

  if (plan === 'forward') {
    await send({ sticker: buffer }, { quoted: message });
    return;
  }

  if (plan === 'static') {
    try {
      await send({ sticker: await createSticker(buffer) }, { quoted: message });
    } catch (error) {
      logger.warn(`figu: falha na figurinha estática (${error.message})`);
      await fail(`❌ Não consegui montar a figurinha: ${error.message}`);
    }
    return;
  }

  if (plan === 'audio') {
    try {
      const ogg = await toOpusOgg(buffer, 'ogg');
      const seconds = await mediaDuration(buffer, 'ogg');
      const size = await sendAudioSticker(socket, jid, { ogg, seconds, animated: false });
      logger.info(`figu: áudio com figurinha fixa (${Math.round(size / 1024)} KB, ${seconds}s)`);
    } catch (error) {
      logger.warn(`figu (áudio): ${error.message}`);
      await fail(`❌ Não foi possível enviar a figurinha com áudio: ${error.message}`);
    }
    return;
  }

  if (plan === 'video-silent') {
    try {
      const webp = await toStickerWebp(buffer, { animated: true });
      await send({ sticker: webp }, { quoted: message });
    } catch (error) {
      logger.warn(`figu: conversão sem som falhou (${error.message})`);
      await fail(`❌ Não consegui converter o vídeo: ${error.message}`);
    }
    return;
  }

  let webp;
  let ogg;
  let seconds;
  try {
    [webp, ogg, seconds] = await Promise.all([
      toStickerWebp(buffer, { animated: true }),
      toOpusOgg(buffer),
      mediaDuration(buffer)
    ]);
  } catch (error) {
    logger.warn(`figu: conversão falhou (${error.message})`);
    await fail(`❌ Não consegui converter o vídeo: ${error.message}`);
    return;
  }

  try {
    const size = await sendAudioSticker(socket, jid, { webp, ogg, seconds, animated: true });
    logger.info(`figu: figurinha com som enviada (${Math.round(size / 1024)} KB, ${seconds}s)`);
  } catch (error) {
    // O envio nativo é o único que junta som e figurinha; se ele não passar,
    // a figurinha e o áudio vão separados para o usuário não ficar sem nada.
    logger.warn(`figu: envio nativo falhou (${error.message}); enviando separado`);
    try {
      await sendSplit(socket, jid, webp, ogg);
      await warn(`⚠️ O WhatsApp recusou a figurinha com som (${error.message}), então enviei a figurinha e o áudio separados.`);
    } catch (fallbackError) {
      await fail(`❌ Não foi possível enviar: ${fallbackError.message}`);
    }
  }
}

export default {
  name: 'figu',
  description: 'Cria figurinha de foto, vídeo ou áudio (vídeo com som sai com som)',
  commands: ['figu', 'fig', 's', 'sticker', 'figurinha', 'roubar'],
  usage: '{prefix}figu [foto/vídeo/áudio]',
  slow: true,
  handle: async context => runSticker(context)
};
