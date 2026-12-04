import test from 'node:test';
import assert from 'node:assert/strict';
import { proto } from 'baileys';
import { patchEncoders } from '../src/commands/member/figucomaudio.js';

test('patch dos encoders é idempotente', () => {
  assert.doesNotThrow(() => patchEncoders());
  assert.doesNotThrow(() => patchEncoders());
});

test('áudio embutido aumenta o pacote da figurinha', () => {
  patchEncoders();

  const base = proto.Message.fromObject({ stickerMessage: { mimetype: 'image/webp' } });
  const withAudio = proto.Message.fromObject({ stickerMessage: { mimetype: 'image/webp' } });
  withAudio.stickerMessage.audioMessage = { mimetype: 'audio/mp4', seconds: 3, ptt: true };

  const semAudio = proto.Message.encode(base).finish();
  const comAudio = proto.Message.encode(withAudio).finish();

  assert.ok(comAudio.length > semAudio.length);
});
