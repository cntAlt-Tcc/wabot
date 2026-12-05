import { createSticker } from '../../utils/media.js';
import { downloadMedia, pickMedia, sendAudioSticker, sendSplit } from '../../utils/sticker-audio.js';
import { MAX_STICKER_SECONDS, probeMedia, toOpusOgg, toStickerWebp } from '../../utils/video-sticker.js';
import { startProgress } from '../../utils/progress.js';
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

  const kind = found.type === 'document' ? 'video' : found.type;
  // Vídeo é o único que demora o bastante para valer uma caixa de progresso.
  const progress = kind === 'video' ? await startProgress(socket, jid, 'Criando Figurinha') : null;

  let buffer;
  try {
    buffer = await downloadMedia(found, {
      onProgress: (done, total) => {
        // Download é a fatia de 0 a 25% da caixa.
        if (total) progress?.update(Math.min(25, Math.floor((done / total) * 25)), 'Baixando vídeo');
      }
    });
    logger.info(`figu: ${found.type} baixado (${Math.round(buffer.length / 1024)} KB)`);
  } catch (error) {
    await progress?.fail('❌ Falha ao baixar');
    await fail(`❌ Não foi possível baixar a mídia: ${error.message}`);
    return;
  }

  // Uma leitura de cabeçalho dá duração e áudio de uma vez: antes eram duas
  // passadas decodificando o vídeo inteiro, que era o grosso da demora.
  const probe = kind === 'video'
    ? await probeMedia(buffer).catch(() => ({ seconds: MAX_STICKER_SECONDS, hasAudio: false }))
    : { seconds: null, hasAudio: false };
  const plan = stickerPlan({ kind, forceSilent, hasAudio: probe.hasAudio });
  const title = plan === 'video-sound' ? 'Criando Fig Com Áudio' : 'Criando Figurinha';
  await progress?.update(25, 'Vídeo recebido', title);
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
      await progress?.update(50, 'Convertendo figurinha');
      const webp = await toStickerWebp(buffer, { animated: true, seconds: probe.seconds });
      await progress?.update(75, 'Enviando figurinha');
      await send({ sticker: webp }, { quoted: message });
      await progress?.close('✅ Figurinha pronta');
    } catch (error) {
      logger.warn(`figu: conversão sem som falhou (${error.message})`);
      await progress?.fail('❌ Falha na conversão');
      await fail(`❌ Não consegui converter o vídeo: ${error.message}`);
    }
    return;
  }

  let webp;
  let ogg;
  const seconds = probe.seconds;
  try {
    [webp, ogg] = await Promise.all([
      toStickerWebp(buffer, { animated: true, seconds }).then(converted => {
        void progress?.update(50, 'Convertendo figurinha');
        return converted;
      }),
      toOpusOgg(buffer)
    ]);
  } catch (error) {
    logger.warn(`figu: conversão falhou (${error.message})`);
    await progress?.fail('❌ Falha na conversão');
    await fail(`❌ Não consegui converter o vídeo: ${error.message}`);
    return;
  }

  try {
    await progress?.update(75, 'Enviando figurinha');
    const size = await sendAudioSticker(socket, jid, { webp, ogg, seconds, animated: true });
    await progress?.close('✅ Figurinha pronta');
    logger.info(`figu: figurinha com som enviada (${Math.round(size / 1024)} KB, ${seconds}s)`);
  } catch (error) {
    // O envio nativo é o único que junta som e figurinha; se ele não passar,
    // a figurinha e o áudio vão separados para o usuário não ficar sem nada.
    logger.warn(`figu: envio nativo falhou (${error.message}); enviando separado`);
    try {
      await sendSplit(socket, jid, webp, ogg);
      await progress?.close('⚠️ Enviei separado');
      await warn(`⚠️ O WhatsApp recusou a figurinha com som (${error.message}), então enviei a figurinha e o áudio separados.`);
    } catch (fallbackError) {
      await progress?.fail('❌ Falha no envio');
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
