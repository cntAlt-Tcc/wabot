import { execFile, execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import ffmpegStatic from 'ffmpeg-static';

export const MAX_STICKER_SECONDS = 10;
export const MAX_STICKER_BYTES = 1024 * 1024;
export const OPUS_MIME = 'audio/ogg; codecs=opus';

const PAD_FILTER = 'scale=512:512:flags=lanczos,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#00000000';
// Qualidade cai até caber no limite de 1 MB do WhatsApp.
const QUALITIES = [
  { lossless: 1, quality: 50, fps: 8 },
  { lossless: 0, quality: 60, fps: 8 },
  { lossless: 0, quality: 40, fps: 6 }
];

// O binário do ffmpeg-static nem sempre chega no host (instalação sem download,
// imagem enxuta): procura também no PATH e nos caminhos usuais antes de desistir.
const FFMPEG_CANDIDATES = [...new Set([
  process.env.FFMPEG_PATH,
  ffmpegStatic,
  'ffmpeg',
  '/usr/bin/ffmpeg',
  '/usr/local/bin/ffmpeg'
].filter(Boolean))];

let resolvedBinary;

export function resolveFfmpeg() {
  if (resolvedBinary) return resolvedBinary;
  for (const candidate of FFMPEG_CANDIDATES) {
    try {
      execFileSync(candidate, ['-version'], { timeout: 5000, stdio: 'pipe' });
      resolvedBinary = candidate;
      return candidate;
    } catch {
      // tenta o próximo
    }
  }
  return null;
}

/** Diagnóstico usado pelo painel: qual binário foi achado e qual a versão. */
export function ffmpegInfo() {
  const binary = resolveFfmpeg();
  if (!binary) return { ok: false, binary: null, version: null, candidates: FFMPEG_CANDIDATES };
  let version = null;
  try {
    version = String(execFileSync(binary, ['-version'], { timeout: 5000, stdio: 'pipe' })).split('\n')[0];
  } catch {
    // versão é informativa; o binário já respondeu ao probe
  }
  return { ok: true, binary, version, candidates: FFMPEG_CANDIDATES };
}

function run(args) {
  const binary = resolveFfmpeg();
  if (!binary) {
    return Promise.reject(new Error('ffmpeg não encontrado no servidor (instale ou defina FFMPEG_PATH)'));
  }
  return new Promise((resolve, reject) => {
    execFile(binary, ['-nostdin', ...args], { maxBuffer: 8 * 1024 * 1024 }, (error, _stdout, stderr) => {
      if (error) {
        const detail = String(stderr || error.message).trim().split('\n').slice(-2).join(' ');
        reject(new Error(detail || 'falha ao converter a mídia'));
        return;
      }
      resolve(String(stderr || ''));
    });
  });
}

async function withTempInput(buffer, extension, task) {
  const dir = await mkdtemp(path.join(tmpdir(), 'wabot-sticker-'));
  try {
    const input = path.join(dir, `in.${extension}`);
    await writeFile(input, buffer);
    return await task(input, dir);
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/** Vídeo (ou imagem) → figurinha webp. Anima e limita a 10s quando é vídeo. */
export async function toStickerWebp(buffer, { seconds = MAX_STICKER_SECONDS, animated = true } = {}) {
  return withTempInput(buffer, 'mp4', async (input, dir) => {
    const output = path.join(dir, 'out.webp');
    let last;
    for (const attempt of QUALITIES) {
      const args = ['-y', '-i', input];
      if (animated) args.push('-t', String(seconds), '-vf', `${PAD_FILTER},fps=${attempt.fps}`, '-an');
      else args.push('-vf', PAD_FILTER, '-frames:v', '1');
      args.push(
        '-vcodec', 'libwebp', '-lossless', String(attempt.lossless),
        '-q:v', String(attempt.quality), '-compression_level', '4',
        '-loop', '0', '-preset', 'default', '-vsync', '0', output
      );
      await run(args);
      last = await readFile(output);
      if (last.length <= MAX_STICKER_BYTES) return last;
    }
    return last;
  });
}

/** Áudio (ou o áudio de um vídeo) → ogg/opus, o formato que o WhatsApp usa. */
export async function toOpusOgg(buffer, extension = 'mp4') {
  return withTempInput(buffer, extension, async (input, dir) => {
    const output = path.join(dir, 'out.ogg');
    await run(['-y', '-i', input, '-vn', '-c:a', 'libopus', '-b:a', '64k', '-ar', '48000', '-ac', '1', output]);
    return readFile(output);
  });
}

/** O vídeo tem faixa de áudio? Sem isso a figurinha "com som" sairia muda. */
export async function hasAudioStream(buffer, extension = 'mp4') {
  return withTempInput(buffer, extension, async input => {
    const output = await run(['-i', input, '-f', 'null', '-']).catch(error => error.message);
    return /:\s*Audio:/.test(String(output));
  });
}

/** Duração em segundos, lida do próprio ffmpeg (não depende de ffprobe). */
export async function mediaDuration(buffer, extension = 'mp4') {
  return withTempInput(buffer, extension, async input => {
    const output = await run(['-i', input, '-f', 'null', '-']).catch(error => error.message);
    const matches = [...String(output).matchAll(/time=(\d+):(\d+):(\d+\.\d+)/g)];
    if (!matches.length) return MAX_STICKER_SECONDS;
    const [, h, m, s] = matches.at(-1);
    return Math.min(MAX_STICKER_SECONDS, Math.round(Number(h) * 3600 + Number(m) * 60 + Number(s)));
  });
}

export default {
  toStickerWebp,
  toOpusOgg,
  mediaDuration,
  hasAudioStream,
  resolveFfmpeg,
  ffmpegInfo,
  MAX_STICKER_SECONDS,
  OPUS_MIME
};
