import { randomBytes } from 'node:crypto';
import { proto } from 'baileys';
import { contextInfo } from '../../utils/message.js';
import logger from '../../logger.js';

// Figurinha base que o WhatsApp entrega com som: o áudio vai embutido nela.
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

/**
 * O Baileys não conhece os campos de figurinha com áudio. Aqui eles são
 * acrescentados ao encoder do protobuf: audioMessage (210) dentro de
 * StickerMessage e audioStickerMessage (1074) dentro de Message.
 */
export function patchEncoders() {
  const message = proto.Message;
  if (
    typeof message.encode !== 'function' ||
    typeof message.FutureProofMessage?.encode !== 'function' ||
    typeof message.StickerMessage?.encode !== 'function' ||
    typeof message.AudioMessage?.encode !== 'function'
  ) {
    throw new Error('a versão do Baileys não tem os tipos necessários.');
  }
  if (message[PATCH]) return;

  const fields = [
    [message, 'audioStickerMessage', 1074, message.FutureProofMessage],
    [message.StickerMessage, 'audioMessage', 210, message.AudioMessage]
  ];

  for (const [type, field, tag, schema] of fields) {
    const encode = type.encode;
    type.encode = function patched(value, writer) {
      const result = encode.call(this, value, writer);
      if (value?.[field]) {
        return schema.encode(value[field], result.uint32(tag).fork()).ldelim();
      }
      return result;
    };
  }

  Object.defineProperty(message, PATCH, { value: true });
}

export default {
  name: 'figucomaudio',
  description: 'Cria uma figurinha com som a partir de um áudio',
  commands: ['figucomaudio', 'audiosticker', 'figurinhasom', 'stickercomaudio', 'somaudio', 'sa'],
  usage: '{prefix}figucomaudio [áudio]',
  handle: async ({ socket, message, jid, reply }) => {
    const audio = message?.message?.audioMessage || contextInfo(message)?.quotedMessage?.audioMessage;
    if (!audio) {
      await reply('❌ Marque um áudio para criar a figurinha com som.');
      return;
    }

    try {
      patchEncoders();
      const sticker = proto.Message.fromObject({ stickerMessage: { ...AUDIO_STICKER } });
      sticker.stickerMessage.audioMessage = audio;

      await socket.relayMessage(jid, {
        proto: sticker,
        audioStickerMessage: { message: sticker },
        messageContextInfo: { messageSecret: randomBytes(32) }
      }, {});
    } catch (error) {
      logger.error(`figucomaudio: ${error.message}`);
      await reply(`❌ Não foi possível enviar a figurinha com áudio: ${error.message}`);
    }
  }
};
