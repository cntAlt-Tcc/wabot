import QRCode from 'qrcode';

const MAX_QR_TEXT_LENGTH = 2000;

export default {
  name: 'qr',
  description: 'Gera um QR Code a partir de um texto ou link',
  commands: ['qr', 'fazer_qr'],
  usage: '{prefix}fazer_qr <texto ou link>',
  handle: async ({ fullArgs, prefix, reply, send, message }) => {
    const value = fullArgs.trim();
    if (!value || value.length > MAX_QR_TEXT_LENGTH) {
      await reply(`❌ Informe um texto de até ${MAX_QR_TEXT_LENGTH} caracteres.\nExemplo: *${prefix}fazer_qr https://exemplo.com*`);
      return;
    }
    const image = await QRCode.toBuffer(value, {
      type: 'png',
      width: 512,
      margin: 2,
      errorCorrectionLevel: 'M'
    });
    await send({ image, mimetype: 'image/png', caption: '📱 QR Code gerado.' }, { quoted: message });
  }
};
