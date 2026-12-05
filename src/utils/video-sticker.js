import { execFile, execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import ffmpegStatic from 'ffmpeg-static';

export const MAX_STICKER_SECONDS = 10;
export const MAX_STICKER_BYTES = 1024 * 1024;
export const OPUS_MIME = 'audio/ogg; codecs=opus';

const PAD_FILTER = 'scale=512:512:flags=bicubic,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#00000000';
// Qualidade cai até caber no limite de 1 MB do WhatsApp. A primeira tentativa é
// escolhida pela duração: vídeo curto aguenta mais qualidade, longo não.
const FALLBACKS = [
  { quality: 55, fps: 10 },
  { quality: 40, fps: 8 },
  { quality: 30, fps: 6 }
];

function qualityLadder(seconds) {
  const first = seconds <= 3
    ? { quality: 75, fps: 12 }
    : seconds <= 6
      ? { quality: 60, fps: 10 }
      : { quality: 45, fps: 8 };
  const ladder = [first];
  for (const step of FALLBACKS) {
    if (step.quality < ladder.at(-1).quality) ladder.push(step);
  }
  return ladder;
}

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

/** Roda o ffmpeg e devolve o stderr, mesmo quando ele sai com erro (probe). */
function inspect(args) {
  const binary = resolveFfmpeg();
  if (!binary) {
    return Promise.reject(new Error('ffmpeg não encontrado no servidor (instale ou defina FFMPEG_PATH)'));
  }
  return new Promise(resolve => {
    execFile(binary, ['-nostdin', ...args], { maxBuffer: 8 * 1024 * 1024 }, (_error, _stdout, stderr) => {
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

/**
 * Duração e faixa de áudio numa passada só. O ffmpeg sem arquivo de saída só lê
 * o cabeçalho e sai — não decodifica o vídeo inteiro como `-f null -` fazia.
 */
export async function probeMedia(buffer, extension = 'mp4') {
  return withTempInput(buffer, extension, async input => {
    const text = await inspect(['-i', input]);
    const duration = text.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
    const seconds = duration
      ? Number(duration[1]) * 3600 + Number(duration[2]) * 60 + Number(duration[3])
      : null;
    return {
      seconds: seconds ? Math.min(MAX_STICKER_SECONDS, Math.max(1, Math.round(seconds))) : MAX_STICKER_SECONDS,
      hasAudio: /: Audio: /.test(text)
    };
  });
}

/** Vídeo (ou imagem) → figurinha webp. Anima e limita a 10s quando é vídeo. */
export async function toStickerWebp(buffer, { seconds = MAX_STICKER_SECONDS, animated = true } = {}) {
  return withTempInput(buffer, 'mp4', async (input, dir) => {
    const output = path.join(dir, 'out.webp');
    const ladder = animated ? qualityLadder(seconds) : [{ quality: 75, fps: 12 }];
    let last;
    for (const attempt of ladder) {
      const args = ['-y', '-i', input];
      if (animated) args.push('-t', String(seconds), '-vf', `${PAD_FILTER},fps=${attempt.fps}`, '-an');
      else args.push('-vf', PAD_FILTER, '-frames:v', '1');
      args.push(
        '-vcodec', 'libwebp', '-lossless', '0',
        '-q:v', String(attempt.quality), '-compression_level', '3',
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
  return (await probeMedia(buffer, extension).catch(() => ({ hasAudio: false }))).hasAudio;
}

/** Duração em segundos, lida do próprio ffmpeg (não depende de ffprobe). */
export async function mediaDuration(buffer, extension = 'mp4') {
  return (await probeMedia(buffer, extension).catch(() => ({ seconds: MAX_STICKER_SECONDS }))).seconds;
}

export default {
  toStickerWebp,
  toOpusOgg,
  probeMedia,
  mediaDuration,
  hasAudioStream,
  resolveFfmpeg,
  ffmpegInfo,
  MAX_STICKER_SECONDS,
  OPUS_MIME
};
