export const LINK_PATTERN = /(https?:\/\/|www\.|chat\.whatsapp\.com\/|wa\.me\/|t\.me\/|discord\.(gg|com\/invite)|bit\.ly\/|youtu\.be\/|tiktok\.com\/|instagram\.com\/|facebook\.com\/)/i;

export const MEDIA_KEYS = ['imageMessage', 'videoMessage', 'audioMessage', 'documentMessage', 'stickerMessage'];

export function hasBlockedLink(text) {
  return Boolean(text) && LINK_PATTERN.test(text);
}

export function hasMedia(message) {
  return Boolean(message) && MEDIA_KEYS.some(key => message[key]);
}

/**
 * O anti-apagar reenvia a mídia como encaminhamento (mantém imagem, vídeo,
 * áudio e documento). Texto puro continua indo junto com o aviso.
 */
export function deletedPlan(original) {
  const header = ['🚫 *MENSAGEM APAGADA*', `👤 Autor: @${original.mentionNumber || original.number}`];
  if (hasMedia(original.message)) {
    return { text: header.join('\n'), forward: { key: original.key, message: original.message } };
  }
  return { text: [...header, '', original.text].join('\n'), forward: null };
}

export default { LINK_PATTERN, MEDIA_KEYS, hasBlockedLink, hasMedia, deletedPlan };
