import { generateMessageID, generateMessageIDV2, prepareWAMessageMedia, proto } from 'baileys';
import { contextInfo } from '../../utils/message.js';
import { downloadMediaFromMessage } from '../../utils/media.js';
import { OPUS_MIME, mediaDuration, toOpusOgg, toStickerWebp } from '../../utils/video-sticker.js';
import logger from '../../logger.js';

const MAX_VIDEO_BYTES = 24 * 1024 * 1024;

// Figurinha estática usada quando o usuário marca só um áudio.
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

function varint(value) {
  const bytes = [];
  let n = Number(value);
  while (n > 127) {
    bytes.push((n & 0x7f) | 0x80);
    n = Math.floor(n / 128);
  }
  bytes.push(n);
  return Buffer.from(bytes);
}

function campo(numero, bytes) {
  const buffer = Buffer.from(bytes);
  return Buffer.concat([varint(numero * 8 + 2), varint(buffer.length), buffer]);
}

/**
 * Monta o payload nativo de figurinha com som que o WhatsApp Web envia:
 * Message.audioStickerMessage (134) → message (1) → stickerMessage (26)
 * → audioMessage (26). O proto do Baileys não conhece esses campos, então os
 * bytes são montados à mão e enviados por relayMessage.
 */
export function buildAudioStickerBytes(stickerMessage, audioMessage) {
  const stickerBytes = proto.Message.StickerMessage.encode(stickerMessage).finish();
  const audioBytes = proto.Message.AudioMessage.encode(audioMessage).finish();
  const stickerWithAudio = Buffer.concat([Buffer.from(stickerBytes), campo(26, audioBytes)]);
  return campo(134, campo(1, campo(26, stickerWithAudio)));
}

let patched = false;

export function patchProto() {
  if (patched || typeof proto?.Message?.encode !== 'function') return;
  patched = true;

  const original = proto.Message.encode.bind(proto.Message);
  const asWriter = bytes => ({ finish: () => new Uint8Array(bytes) });

  proto.Message.encode = function encode(message, writer) {
    if (message?.__crudo && !writer) return asWriter(message.__crudo);

    // Nos outros dispositivos a mensagem vai dentro de deviceSentMessage (31):
    // troca só o conteúdo interno pelos bytes crus.
    const sent = message?.deviceSentMessage;
    if (!writer && sent?.message?.__crudo) {
      const rest = { ...message };
      delete rest.deviceSentMessage;
      const base = Buffer.from(original(rest).finish());
      const parts = [];
      if (sent.destinationJid) parts.push(campo(1, Buffer.from(String(sent.destinationJid))));
      parts.push(campo(2, sent.message.__crudo));
      if (sent.phash) parts.push(campo(3, Buffer.from(String(sent.phash))));
      return asWriter(Buffer.concat([base, campo(31, Buffer.concat(parts))]));
    }

    return original(message, writer);
  };
}

function pickMedia(message, type) {
  const current = message?.message?.[`${type}Message`];
  if (current) return current;
  return contextInfo(message)?.quotedMessage?.[`${type}Message`] || null;
}

async function sendAudioSticker(socket, jid, stickerMessage, audioMessage) {
  patchProto();
  const bytes = buildAudioStickerBytes(stickerMessage, audioMessage);
  const newId = generateMessageIDV2 || generateMessageID;
  const messageId = socket.user?.id ? newId(socket.user.id) : newId();
  await socket.relayMessage(jid, { __crudo: bytes, audioStickerMessage: {} }, { messageId });
  return bytes.length;
}

export default {
  name: 'figucomaudio',
  description: 'Cria uma figurinha com o vídeo e o som do vídeo marcado',
  commands: ['figucomaudio', 'audiosticker', 'figurinhasom', 'stickercomaudio', 'somaudio', 'sa', 'sts'],
  usage: '{prefix}figucomaudio (marcando um vídeo ou áudio)',
  handle: async ({ socket, message, jid, reply }) => {
    const video = pickMedia(message, 'video');
    const audio = pickMedia(message, 'audio');

    if (!video && !audio) {
      await reply('❌ Marque um *vídeo* (a figurinha sai com o vídeo e o áudio dele) ou um áudio.');
      return;
    }

    const upload = { upload: socket.waUploadToServer };

    if (audio && !video) {
      try {
        const { buffer } = await downloadMediaFromMessage(message, ['audio'], { maxBytes: MAX_VIDEO_BYTES });
        const ogg = await toOpusOgg(buffer, 'ogg');
        const seconds = await mediaDuration(buffer, 'ogg');
        const stickerMessage = { ...AUDIO_STICKER };
        const uploaded = await prepareWAMessageMedia(
          { audio: ogg, mimetype: OPUS_MIME, ptt: false, seconds },
          upload
        );
        const audioMessage = { ...uploaded.audioMessage, seconds, ptt: false };
        await sendAudioSticker(socket, jid, stickerMessage, audioMessage);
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
      const webp = await toStickerWebp(buffer, { animated: true });
      const ogg = await toOpusOgg(buffer);
      const seconds = await mediaDuration(buffer);

      const [stickerUpload, audioUpload] = await Promise.all([
        prepareWAMessageMedia({ sticker: webp }, upload),
        prepareWAMessageMedia({ audio: ogg, mimetype: OPUS_MIME, ptt: false, seconds }, upload)
      ]);

      const stickerMessage = {
        ...stickerUpload.stickerMessage,
        width: stickerUpload.stickerMessage?.width || 512,
        height: stickerUpload.stickerMessage?.height || 512,
        isAnimated: true,
        isAvatar: false,
        isAiSticker: false,
        isLottie: false
      };
      const audioMessage = { ...audioUpload.audioMessage, seconds, ptt: false };

      const size = await sendAudioSticker(socket, jid, stickerMessage, audioMessage);
      logger.info(`figucomaudio: figurinha com som enviada (${Math.round(size / 1024)} KB, ${seconds}s)`);
    } catch (error) {
      // Sem ffmpeg/upload a figurinha não sai; a nota de vídeo mantém o áudio.
      logger.warn(`figucomaudio: falhou (${error.message}). Enviando nota de vídeo.`);
      try {
        await socket.sendMessage(jid, { video: buffer, ptv: true, mimetype: 'video/mp4' });
        await reply('⚠️ Não consegui montar a figurinha animada, então enviei o vídeo com áudio.');
      } catch (fallbackError) {
        await reply(`❌ Não foi possível enviar: ${fallbackError.message}`);
      }
    }
  }
};
