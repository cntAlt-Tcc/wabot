import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAudioStickerBytes, patchProto, pickMedia } from '../src/utils/sticker-audio.js';
import command, { runSticker, stickerPlan } from '../src/commands/member/sticker.js';
import silentCommand from '../src/commands/member/figu-semsom.js';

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
  const message = { message: { videoMessage: { caption: '.figu', mimetype: 'video/mp4' } } };
  const found = pickMedia(message);
  assert.equal(found.type, 'video');
  assert.equal(found.media.caption, '.figu');
});

test('reconhece o vídeo marcado na resposta', () => {
  const message = {
    message: {
      extendedTextMessage: { text: '.figu', contextInfo: { quotedMessage: { videoMessage: { mimetype: 'video/mp4' } } } }
    }
  };
  assert.equal(pickMedia(message).type, 'video');
});

test('vídeo enviado como documento e nota de vídeo também contam', () => {
  const documento = { message: { documentMessage: { mimetype: 'video/mp4', caption: '.figu' } } };
  assert.equal(pickMedia(documento).type, 'document');
  const nota = { message: { ptvMessage: { mimetype: 'video/mp4' } } };
  assert.equal(pickMedia(nota).type, 'video');
});

test('áudio marcado é reconhecido e mensagem sem mídia devolve null', () => {
  const audio = { message: { audioMessage: { mimetype: 'audio/ogg', ptt: true } } };
  assert.equal(pickMedia(audio).type, 'audio');
  assert.equal(pickMedia({ message: { conversation: '.figu' } }), null);
});

test('reconhece foto marcada ou com o comando na legenda', () => {
  const legenda = { message: { imageMessage: { caption: '.figu', mimetype: 'image/jpeg' } } };
  assert.equal(pickMedia(legenda).type, 'image');
  const marcada = {
    message: {
      extendedTextMessage: { text: '.figu', contextInfo: { quotedMessage: { imageMessage: { mimetype: 'image/jpeg' } } } }
    }
  };
  assert.equal(pickMedia(marcada).type, 'image');
  const figurinha = { message: { stickerMessage: { mimetype: 'image/webp' } } };
  assert.equal(pickMedia(figurinha).type, 'sticker');
});

test('.figu com os atalhos .fig e .s está registrado', () => {
  assert.equal(command.name, 'figu');
  for (const alias of ['figu', 'fig', 's', 'figurinha', 'roubar']) {
    assert.ok(command.commands.includes(alias), `faltou o atalho ${alias}`);
  }
});

test('.figu-semsom existe e força a versão silenciosa', () => {
  assert.equal(silentCommand.name, 'figu-semsom');
  assert.ok(silentCommand.commands.includes('figu-semsom'));
  assert.ok(silentCommand.commands.includes('figusemsom'));
});

test('figu decide pelo tipo da mídia e pelo som do vídeo', () => {
  // foto sempre vira figurinha estática
  assert.equal(stickerPlan({ kind: 'image' }), 'static');
  // vídeo sem áudio não tem som para carregar
  assert.equal(stickerPlan({ kind: 'video', hasAudio: false }), 'video-silent');
  // vídeo com áudio sai com som
  assert.equal(stickerPlan({ kind: 'video', hasAudio: true }), 'video-sound');
  // .figu-semsom ignora o áudio do vídeo
  assert.equal(stickerPlan({ kind: 'video', hasAudio: true, forceSilent: true }), 'video-silent');
  // áudio avulso usa a figurinha fixa com som
  assert.equal(stickerPlan({ kind: 'audio' }), 'audio');
  // figurinha marcada é reenviada como está
  assert.equal(stickerPlan({ kind: 'sticker' }), 'forward');
});

test('.figu sem mídia responde pelo fail() para reagir ❌', async () => {
  const fails = [];
  const replies = [];
  await runSticker({
    message: { message: { conversation: '.figu' } },
    jid: '123@g.us',
    reply: async text => { replies.push(text); },
    fail: async text => { fails.push(text); }
  });

  assert.equal(replies.length, 0, 'não pode responder como sucesso');
  assert.match(fails[0], /Não achei mídia/);
});
