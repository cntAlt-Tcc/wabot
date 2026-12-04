import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {
  convertStickerToImage,
  createFlippedSticker,
  createMeme,
  createSticker,
  downloadMediaFromMessage,
  downloadViewOnceMedia,
  normalizeProfilePhoto,
  MAX_STICKER_BYTES
} from '../src/utils/media.js';

async function sampleImage() {
  return sharp({
    create: {
      width: 256,
      height: 128,
      channels: 4,
      background: { r: 220, g: 40, b: 80, alpha: 1 }
    }
  }).png().toBuffer();
}

test('figurinha fica em WebP quadrado, até 512 px e dentro do limite do WhatsApp', async () => {
  const sticker = await createSticker(await sampleImage());
  const metadata = await sharp(sticker).metadata();

  assert.equal(metadata.format, 'webp');
  assert.ok(metadata.width <= 512);
  assert.ok(metadata.height <= 512);
  assert.ok(sticker.length <= MAX_STICKER_BYTES);
});

test('figu_flip gera uma figurinha WebP dentro do limite', async () => {
  const sticker = await createFlippedSticker(await sampleImage());
  const metadata = await sharp(sticker).metadata();

  assert.equal(metadata.format, 'webp');
  assert.ok(metadata.width <= 512);
  assert.ok(sticker.length <= MAX_STICKER_BYTES);
});

test('figurinha convertida gera PNG e foto de grupo é normalizada em JPEG quadrado', async () => {
  const sticker = await createSticker(await sampleImage());
  const image = await convertStickerToImage(sticker);
  const photo = await normalizeProfilePhoto(image);
  const imageMetadata = await sharp(image).metadata();
  const photoMetadata = await sharp(photo).metadata();

  assert.equal(imageMetadata.format, 'png');
  assert.equal(photoMetadata.format, 'jpeg');
  assert.equal(photoMetadata.width, 640);
  assert.equal(photoMetadata.height, 640);
});

test('conversão rejeita bytes que não são uma imagem suportada', async () => {
  await assert.rejects(createSticker(Buffer.from('not an image')), /Input buffer contains unsupported image format/);
});

test('mídia de visualização única não pode ser baixada por conversor', async () => {
  await assert.rejects(
    downloadMediaFromMessage({
      message: { viewOnceMessage: { message: { imageMessage: {} } } }
    }),
    /visualização única não pode ser copiada/
  );
  await assert.rejects(
    downloadMediaFromMessage({
      message: {
        extendedTextMessage: {
          contextInfo: {
            quotedMessage: { viewOnceMessageV2: { message: { imageMessage: {} } } }
          }
        }
      }
    }),
    /visualização única não pode ser copiada/
  );
});

test('revelar recusa mensagem que não é de visualização única', async () => {
  await assert.rejects(
    downloadViewOnceMedia({ message: { conversation: 'oi' } }),
    /visualização única/
  );
  await assert.rejects(
    downloadViewOnceMedia({ message: { imageMessage: { url: 'https://exemplo' } } }),
    /visualização única/
  );
});

test('meme aplica legendas como texto, sem interpretar marcação do usuário', async () => {
  const meme = await createMeme(await sampleImage(), '<script>', 'ÁGUA & CAFÉ');
  const metadata = await sharp(meme).metadata();

  assert.equal(metadata.format, 'jpeg');
  assert.ok(metadata.width <= 1024);
  assert.ok(metadata.height <= 1024);
});
