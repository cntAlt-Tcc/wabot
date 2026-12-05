import {
  downloadContentFromMessage,
  generateMessageID,
  generateMessageIDV2,
  prepareWAMessageMedia,
  proto
} from 'baileys';
import { contextInfo, unwrap } from '../../utils/message.js';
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

/**
 * Acha a mídia na mensagem atual (vídeo com o comando na legenda, nota de voz,
 * vídeo avulso) ou na mensagem marcada. Sem o primeiro caso o comando só
 * funcionava respondendo a um vídeo.
 */
export function pickMedia(message) {
  const candidates = [unwrap(message)];
  const quoted = contextInfo(message)?.quotedMessage;
  if (quoted) candidates.push(unwrap({ message: quoted }));

  for (const content of candidates) {
    if (!content) continue;
    if (content.videoMessage) return { type: 'video', media: content.videoMessage };
    if (content.ptvMessage) return { type: 'video', media: content.ptvMessage };
    if (content.gifMessage) return { type: 'video', media: content.gifMessage };
    if (content.documentMessage && /^video\//i.test(content.documentMessage.mimetype || '')) {
      return { type: 'document', media: content.documentMessage };
    }
    if (content.audioMessage) return { type: 'audio', media: content.audioMessage };
  }
  return null;
}

async function downloadMedia({ type, media }) {
  const stream = await downloadContentFromMessage(media, type);
  const chunks = [];
  let size = 0;
  for await (const chunk of stream) {
    size += chunk.length;
    if (size > MAX_VIDEO_BYTES) {
      throw new Error(`a mídia deve ter no máximo ${Math.round(MAX_VIDEO_BYTES / (1024 * 1024))} MB`);
    }
    chunks.push(chunk);
  }
  if (!size) throw new Error('não foi possível baixar a mídia');
  return Buffer.concat(chunks);
}

async function sendNative(socket, jid, webp, ogg, seconds, animated) {
  if (typeof socket?.relayMessage !== 'function' || typeof socket?.waUploadToServer !== 'function') {
    throw new Error('socket sem relayMessage/upload (bot não está conectado)');
  }
  patchProto();

  const upload = { upload: socket.waUploadToServer };
  const [stickerUpload, audioUpload] = await Promise.all([
    prepareWAMessageMedia({ sticker: webp }, upload),
    prepareWAMessageMedia({ audio: ogg, mimetype: OPUS_MIME, ptt: false, seconds }, upload)
  ]);

  const stickerMessage = stickerUpload?.stickerMessage;
  const audioMessage = audioUpload?.audioMessage;
  if (!stickerMessage || !audioMessage) throw new Error('upload não devolveu figurinha/áudio');

  stickerMessage.isAnimated = Boolean(animated);
  stickerMessage.width = stickerMessage.width || 512;
  stickerMessage.height = stickerMessage.height || 512;
  audioMessage.seconds = seconds;
  audioMessage.ptt = false;

  const bytes = buildAudioStickerBytes(stickerMessage, audioMessage);
  const newId = generateMessageIDV2 || generateMessageID;
  const messageId = socket.user?.id ? newId(socket.user.id) : newId();

  await socket.relayMessage(jid, { __crudo: bytes, audioStickerMessage: {} }, { messageId });
  return bytes.length;
}

async function sendSplit(socket, jid, webp, ogg) {
  await socket.sendMessage(jid, { sticker: webp });
  await socket.sendMessage(jid, { audio: ogg, mimetype: OPUS_MIME, ptt: false });
}

export default {
  name: 'figucomaudio',
  description: 'Cria uma figurinha com o vídeo e o som do vídeo marcado',
  commands: [
    'figucomaudio',
    'figuaudio',
    'figcomaudio',
    'figcomsom',
    'figurinhaaudio',
    'audiosticker',
    'figurinhasom',
    'stickercomaudio',
    'somaudio',
    'sa',
    'sts'
  ],
  usage: '{prefix}figucomaudio (com um vídeo na legenda ou marcando um vídeo/áudio)',
  handle: async ({ socket, message, jid, reply }) => {
    const found = pickMedia(message);

    if (!found) {
      await reply(
        '❌ Não achei vídeo nem áudio. Mande o vídeo com o comando na legenda ou marque um vídeo/áudio.'
      );
      return;
    }

    let buffer;
    try {
      buffer = await downloadMedia(found);
      logger.info(`figucomaudio: mídia baixada (${found.type}, ${Math.round(buffer.length / 1024)} KB)`);
    } catch (error) {
      await reply(`❌ Não foi possível baixar a mídia: ${error.message}`);
      return;
    }

    if (found.type === 'audio') {
      try {
        const ogg = await toOpusOgg(buffer, 'ogg');
        const seconds = await mediaDuration(buffer, 'ogg');
        const size = await sendNative(socket, jid, null, ogg, seconds, false);
        logger.info(`figucomaudio: áudio com figurinha fixa (${Math.round(size / 1024)} KB, ${seconds}s)`);
      } catch (error) {
        logger.warn(`figucomaudio (áudio): ${error.message}`);
        await reply(`❌ Não foi possível enviar a figurinha com áudio: ${error.message}`);
      }
      return;
    }

    let webp;
    let ogg;
    let seconds;
    try {
      webp = await toStickerWebp(buffer, { animated: true });
      logger.info(`figucomaudio: webp ${Math.round(webp.length / 1024)} KB`);
      ogg = await toOpusOgg(buffer);
      logger.info(`figucomaudio: ogg ${Math.round(ogg.length / 1024)} KB`);
      seconds = await mediaDuration(buffer);
    } catch (error) {
      logger.warn(`figucomaudio: conversão falhou (${error.message})`);
      await reply(`❌ Não consegui converter o vídeo: ${error.message}`);
      return;
    }

    try {
      const size = await sendNative(socket, jid, webp, ogg, seconds, true);
      logger.info(`figucomaudio: figurinha com som enviada (${Math.round(size / 1024)} KB, ${seconds}s)`);
    } catch (error) {
      // O envio nativo é o único que junta som e figurinha; se ele não passar,
      // a figurinha e o áudio vão separados para o usuário não ficar sem nada.
      logger.warn(`figucomaudio: envio nativo falhou (${error.message}); enviando separado`);
      try {
        await sendSplit(socket, jid, webp, ogg);
        await reply(`⚠️ O WhatsApp recusou a figurinha com som (${error.message}), então enviei a figurinha e o áudio separados.`);
      } catch (fallbackError) {
        await reply(`❌ Não foi possível enviar: ${fallbackError.message}`);
      }
    }
  }
};
