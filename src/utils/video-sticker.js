import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import ffmpegPath from 'ffmpeg-static';

const MAX_STICKER_SECONDS = 6;
const MAX_STICKER_BYTES = 900 * 1024;
const QUALITIES = [60, 40, 25];

function run(args) {
  return new Promise((resolve, reject) => {
    execFile(ffmpegPath, args, { maxBuffer: 8 * 1024 * 1024 }, (error, _stdout, stderr) => {
      if (error) {
        const detail = String(stderr || error.message).trim().split('\n').slice(-2).join(' ');
        reject(new Error(detail || 'falha ao converter o vídeo'));
        return;
      }
      resolve();
    });
  });
}

async function withTempVideo(buffer, task) {
  const dir = await mkdtemp(path.join(tmpdir(), 'wabot-sticker-'));
  try {
    const input = path.join(dir, 'in.mp4');
    await writeFile(input, buffer);
    return await task(input, dir);
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/** Vídeo → figurinha animada (webp) de até 6s, com o menor tamanho possível. */
export async function videoToAnimatedSticker(buffer, { seconds = MAX_STICKER_SECONDS } = {}) {
  return withTempVideo(buffer, async (input, dir) => {
    const output = path.join(dir, 'out.webp');
    let last;
    for (const quality of QUALITIES) {
      await run([
        '-y', '-i', input,
        '-t', String(seconds),
        '-vf', 'fps=12,scale=320:320:force_original_aspect_ratio=decrease,pad=320:320:(ow-iw)/2:(oh-ih)/2:color=0x00000000',
        '-an', '-vcodec', 'libwebp', '-lossless', '0',
        '-q:v', String(quality), '-compression_level', '4',
        '-loop', '0', '-preset', 'default', '-vsync', '0',
        output
      ]);
      last = await readFile(output);
      if (last.length <= MAX_STICKER_BYTES) return last;
    }
    return last;
  });
}

/** Extrai a faixa de áudio do vídeo em m4a/aac. */
export async function extractAudio(buffer) {
  return withTempVideo(buffer, async (input, dir) => {
    const output = path.join(dir, 'out.m4a');
    await run(['-y', '-i', input, '-vn', '-c:a', 'aac', '-b:a', '64k', '-movflags', '+faststart', output]);
    return readFile(output);
  });
}

export default { videoToAnimatedSticker, extractAudio, MAX_STICKER_SECONDS };
