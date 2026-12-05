import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import ffmpegPath from 'ffmpeg-static';
import { hasAudioStream, mediaDuration, probeMedia, toOpusOgg, toStickerWebp } from '../src/utils/video-sticker.js';

async function makeVideo({ withAudio = true } = {}) {
  const dir = await mkdtemp(path.join(tmpdir(), 'wabot-test-'));
  const file = path.join(dir, 'in.mp4');
  const audioArgs = withAudio ? ['-f', 'lavfi', '-i', 'sine=frequency=440:duration=2'] : [];
  const codecArgs = withAudio ? ['-c:a', 'aac', '-shortest'] : ['-an'];
  await new Promise((resolve, reject) => {
    execFile(ffmpegPath, [
      '-y', '-f', 'lavfi', '-i', 'testsrc=size=160x120:rate=12:duration=2',
      ...audioArgs,
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', ...codecArgs, file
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

test('detecta se o vídeo tem faixa de áudio', async () => {
  const comSom = await makeVideo({ withAudio: true });
  try {
    assert.equal(await hasAudioStream(comSom.buffer), true);
  } finally {
    await rm(comSom.dir, { recursive: true, force: true });
  }

  const mudo = await makeVideo({ withAudio: false });
  try {
    assert.equal(await hasAudioStream(mudo.buffer), false);
  } finally {
    await rm(mudo.dir, { recursive: true, force: true });
  }
});

test('probe lê duração e áudio de uma vez, sem decodificar o vídeo', async () => {
  const comSom = await makeVideo({ withAudio: true });
  const semSom = await makeVideo({ withAudio: false });
  try {
    const a = await probeMedia(comSom.buffer);
    assert.equal(a.seconds, 2);
    assert.equal(a.hasAudio, true);

    const b = await probeMedia(semSom.buffer);
    assert.equal(b.seconds, 2);
    assert.equal(b.hasAudio, false);
  } finally {
    await rm(comSom.dir, { recursive: true, force: true });
    await rm(semSom.dir, { recursive: true, force: true });
  }
});
