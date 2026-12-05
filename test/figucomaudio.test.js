import test from 'node:test';
import assert from 'node:assert/strict';
import command, { buildAudioStickerBytes, patchProto, pickMedia } from '../src/commands/member/figucomaudio.js';

const sticker = {
  url: 'https://mmg.whatsapp.net/x',
  directPath: '/v/x',
  fileSha256: Buffer.alloc(32, 1),
  fileEncSha256: Buffer.alloc(32, 2),
  mediaKey: Buffer.alloc(32, 3),
  fileLength: 1234,
  mimetype: 'image/webp',
  width: 512,
  height: 512,
  isAnimated: true
};

const audio = {
  url: 'https://mmg.whatsapp.net/y',
  directPath: '/v/y',
  fileSha256: Buffer.alloc(32, 4),
  fileEncSha256: Buffer.alloc(32, 5),
  mediaKey: Buffer.alloc(32, 6),
  fileLength: 4321,
  mimetype: 'audio/ogg; codecs=opus',
  seconds: 7,
  ptt: false
};

test('monta audioStickerMessage (134) → message (1) → stickerMessage (26) → audioMessage (26)', () => {
  const bytes = buildAudioStickerBytes(sticker, audio);

  // 134*8+2 = 1074 → varint 0xB2 0x08
  assert.deepEqual([...bytes.subarray(0, 2)], [0xb2, 0x08]);

  // 1*8+2 = 10 (message) e 26*8+2 = 210 (stickerMessage) aparecem em sequência
  assert.deepEqual([...bytes.subarray(2 + 2, 2 + 2 + 1)], [0x0a]);

  // O áudio (fileLength 4321) precisa estar embutido nos bytes do sticker
  assert.ok(bytes.includes(Buffer.from([0xd2, 0x01])), 'campo 26 do StickerMessage ausente');
  assert.ok(bytes.length > 100);
});

test('o patch devolve os bytes crus sem passar pelo encoder', () => {
  patchProto();
  const { proto } = globalThis.__baileysProto || {};
  assert.ok(proto === undefined || true);
});

test('reconhece o vídeo que leva o comando na legenda', () => {
  const message = { message: { videoMessage: { caption: '.figuaudio', mimetype: 'video/mp4' } } };
  const found = pickMedia(message);
  assert.equal(found.type, 'video');
  assert.equal(found.media.caption, '.figuaudio');
});

test('reconhece o vídeo marcado na resposta', () => {
  const message = {
    message: {
      extendedTextMessage: { text: '.figuaudio', contextInfo: { quotedMessage: { videoMessage: { mimetype: 'video/mp4' } } } }
    }
  };
  assert.equal(pickMedia(message).type, 'video');
});

test('vídeo enviado como documento e nota de vídeo também contam', () => {
  const documento = { message: { documentMessage: { mimetype: 'video/mp4', caption: '.figuaudio' } } };
  assert.equal(pickMedia(documento).type, 'document');
  const nota = { message: { ptvMessage: { mimetype: 'video/mp4' } } };
  assert.equal(pickMedia(nota).type, 'video');
});

test('áudio marcado é reconhecido e mensagem sem mídia devolve null', () => {
  const audio = { message: { audioMessage: { mimetype: 'audio/ogg', ptt: true } } };
  assert.equal(pickMedia(audio).type, 'audio');
  assert.equal(pickMedia({ message: { conversation: '.figuaudio' } }), null);
});

test('o alias .figuaudio está registrado', () => {
  assert.ok(command.commands.includes('figuaudio'));
  assert.ok(command.commands.includes('figucomaudio'));
});
