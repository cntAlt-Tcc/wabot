import { randomBytes } from 'node:crypto';
import { prepareWAMessageMedia, proto } from 'baileys';
import { contextInfo } from '../../utils/message.js';
import { downloadMediaFromMessage } from '../../utils/media.js';
import { extractAudio, videoToAnimatedSticker } from '../../utils/video-sticker.js';
import logger from '../../logger.js';

// Figurinha estática base para o caso de o usuário marcar só um áudio.
const AUDIO_STICKER = {
  url: 'https://mmg.whatsapp.net/v/t62.15575-24/914418802_998776306001430_6861763622615627779_n.enc?ccb=11-4&oh=01_Q5Aa6AGUK9fRcG3CtBG_FTfVDGk-sp57A8_C35_nPqvyg3tGTg&oe=6B268895&_nc_sid=5e03e0&mms3=true',
  fileSha256: Buffer.from('l8qenAIPd+CWzPtGGdCaqyrTmzRRUM7xjxxSM96/EYE=', 'base64'),
  fileEncSha256: Buffer.from('nSjnSv8U+3uEmDgJJBMqDgA8k+O6DptnIrvRIHkOdoM=', 'base64'),
  mediaKey: Buffer.from('nWG+qHli3scYN31FAJAgejf6w2oNHy1jWhlVZIv17B0=', 'base64'),
  mimetype: 'image/webp',
  height: 512,
  width: 512,
  directPath: '/v/t62.15575-24/914418802_998776306001430_6861763622615627779_n.enc?ccb=11-4&oh=01_Q5Aa6AGUK9fRcG3CtBG_FTfVDGk-sp57A8_C35_nPqvyg3tGTg&oe=6B268895&_nc_sid=5e03e0',
  fileLength: 48734,
  mediaKeyTimestamp: 1794962736,
  isAnimated: false,
  contextInfo: {},
  stickerSentTs: Date.now(),
  isAvatar: false,
  isAiSticker: false,
  isLottie: false
};

const PATCH = Symbol.for('wabot.audioSticker.encoder');
const MAX_VIDEO_BYTES = 24 * 1024 * 1024;

/**
 * O Baileys não conhece o campo de áudio dentro da figurinha. Aqui ele é
 * acrescentado ao encoder do protobuf (audioMessage = tag 210).
 */
export function patchEncoders() {
  const message = proto.Message;
  if (
    typeof message.encode !== 'function' ||
    typeof message.StickerMessage?.encode !== 'function' ||
    typeof message.AudioMessage?.encode !== 'function'
  ) {
    throw new Error('a versão do Baileys não tem os tipos necessários.');
  }
  if (message[PATCH]) return;

  const encode = message.StickerMessage.encode;
  message.StickerMessage.encode = function patched(value, writer) {
    const result = encode.call(this, value, writer);
    if (value?.audioMessage) {
      return message.AudioMessage.encode(value.audioMessage, result.uint32(210).fork()).ldelim();
    }
    return result;
  };

  Object.defineProperty(message, PATCH, { value: true });
}

function pickMedia(message, type) {
  const current = message?.message?.[`${type}Message`];
  if (current) return current;
  return contextInfo(message)?.quotedMessage?.[`${type}Message`] || null;
}

async function uploadSticker(socket, webp, { animated }) {
  const media = await prepareWAMessageMedia({ sticker: webp }, { upload: socket.upload });
  const { mediaType, ...fields } = media;
  return { ...fields, mimetype: 'image/webp', isAnimated: Boolean(animated) };
}

async function uploadAudio(socket, buffer) {
  const media = await prepareWAMessageMedia(
    { audio: buffer, mimetype: 'audio/mp4', ptt: false },
    { upload: socket.upload }
  );
  const { mediaType, ...fields } = media;
  return { ...fields, mimetype: 'audio/mp4', ptt: false };
}

async function relaySticker(socket, jid, stickerFields, audioFields) {
  const sticker = proto.Message.fromObject({
    stickerMessage: {
      ...stickerFields,
      stickerSentTs: Date.now(),
      isAvatar: false,
      isAiSticker: false,
      isLottie: false,
      contextInfo: {}
    }
  });
  if (audioFields) sticker.stickerMessage.audioMessage = audioFields;

  await socket.relayMessage(jid, {
    stickerMessage: sticker.stickerMessage,
    messageContextInfo: { messageSecret: randomBytes(32) }
  }, {});
}

export default {
  name: 'figucomaudio',
  description: 'Cria uma figurinha com o vídeo e o áudio do vídeo marcado',
  commands: ['figucomaudio', 'audiosticker', 'figurinhasom', 'stickercomaudio', 'somaudio', 'sa'],
  usage: '{prefix}figucomaudio (marcando um vídeo)',
  handle: async ({ socket, message, jid, reply }) => {
    const video = pickMedia(message, 'video');
    const audio = pickMedia(message, 'audio');

    if (!video && !audio) {
      await reply('❌ Marque um *vídeo* (a figurinha sai com o vídeo e o áudio dele).');
      return;
    }

    try {
      patchEncoders();
    } catch (error) {
      await reply(`❌ ${error.message}`);
      return;
    }

    if (audio && !video) {
      try {
        const sticker = proto.Message.fromObject({ stickerMessage: { ...AUDIO_STICKER } });
        sticker.stickerMessage.audioMessage = audio;
        await socket.relayMessage(jid, {
          stickerMessage: sticker.stickerMessage,
          messageContextInfo: { messageSecret: randomBytes(32) }
        }, {});
      } catch (error) {
        logger.error(`figucomaudio (áudio): ${error.message}`);
        await reply(`❌ Não foi possível enviar a figurinha com áudio: ${error.message}`);
      }
      return;
    }

    let buffer;
    try {
      ({ buffer } = await downloadMediaFromMessage(message, ['video'], { maxBytes: MAX_VIDEO_BYTES }));
    } catch (error) {
      await reply(`❌ Não foi possível baixar o vídeo: ${error.message}`);
      return;
    }

    try {
      const webp = await videoToAnimatedSticker(buffer);
      const audioBuffer = await extractAudio(buffer).catch(() => null);
      const stickerFields = await uploadSticker(socket, webp, { animated: true });
      const audioFields = audioBuffer ? await uploadAudio(socket, audioBuffer) : null;
      await relaySticker(socket, jid, stickerFields, audioFields);
    } catch (error) {
      // Sem ffmpeg/upload a figurinha não sai; mandar como nota de vídeo mantém
      // o vídeo e o áudio original para o usuário não ficar sem resposta.
      logger.warn(`figucomaudio: conversão falhou (${error.message}). Enviando como nota de vídeo.`);
      try {
        await socket.sendMessage(jid, { video: buffer, ptv: true, mimetype: 'video/mp4' });
        await reply('⚠️ Não consegui montar a figurinha animada, então enviei o vídeo com áudio.');
      } catch (fallbackError) {
        await reply(`❌ Não foi possível enviar: ${fallbackError.message}`);
      }
    }
  }
};
