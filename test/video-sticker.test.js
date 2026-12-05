import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import ffmpegPath from 'ffmpeg-static';
import { mediaDuration, toOpusOgg, toStickerWebp } from '../src/utils/video-sticker.js';

async function makeVideo() {
  const dir = await mkdtemp(path.join(tmpdir(), 'wabot-test-'));
  const file = path.join(dir, 'in.mp4');
  await new Promise((resolve, reject) => {
    execFile(ffmpegPath, [
      '-y', '-f', 'lavfi', '-i', 'testsrc=size=160x120:rate=12:duration=2',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', file
    ], error => (error ? reject(error) : resolve()));
  });
  return { dir, buffer: await readFile(file) };
}

test('converte vídeo em figurinha animada webp', async () => {
  const { dir, buffer } = await makeVideo();
  try {
    const webp = await toStickerWebp(buffer);
    assert.equal(webp.subarray(0, 4).toString(), 'RIFF');
    assert.equal(webp.subarray(8, 12).toString(), 'WEBP');
    assert.ok(webp.length > 1000);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('extrai o áudio do vídeo em ogg/opus', async () => {
  const { dir, buffer } = await makeVideo();
  try {
    const audio = await toOpusOgg(buffer);
    assert.equal(audio.subarray(0, 4).toString(), 'OggS');
    assert.ok(audio.length > 500);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('mede a duração do vídeo com o próprio ffmpeg', async () => {
  const { dir, buffer } = await makeVideo();
  try {
    assert.equal(await mediaDuration(buffer), 2);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
