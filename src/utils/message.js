function unwrap(message) {
  let content = message?.message;
  for (let depth = 0; depth < 3 && content; depth += 1) {
    if (content.ephemeralMessage?.message) content = content.ephemeralMessage.message;
    else if (content.viewOnceMessage?.message) content = content.viewOnceMessage.message;
    else if (content.viewOnceMessageV2?.message) content = content.viewOnceMessageV2.message;
    else if (content.documentWithCaptionMessage?.message) content = content.documentWithCaptionMessage.message;
    else break;
  }
  return content || {};
}

function extractText(message) {
  const content = unwrap(message);
  return content.conversation
    || content.extendedTextMessage?.text
    || content.imageMessage?.caption
    || content.videoMessage?.caption
    || content.documentMessage?.caption
    || content.buttonsResponseMessage?.selectedDisplayText
    || content.templateButtonReplyMessage?.selectedDisplayText
    || content.listResponseMessage?.title
    || '';
}

/** Texto da mensagem marcada (vazio quando não há citação). */
function quotedText(message) {
  const quoted = contextInfo(message)?.quotedMessage;
  return quoted ? extractText({ message: quoted }) : '';
}

function contextInfo(message) {
  const content = unwrap(message);
  return content.extendedTextMessage?.contextInfo
    || content.imageMessage?.contextInfo
    || content.videoMessage?.contextInfo
    || content.documentMessage?.contextInfo
    || content.audioMessage?.contextInfo
    || {};
}

function isIgnorableContent(message) {
  const content = unwrap(message);
  return Boolean(
    content.protocolMessage
    || content.reactionMessage
    || content.pollUpdateMessage
    || content.senderKeyDistributionMessage
  );
}

// Classifica a mídia de uma mensagem recebida (message.message) ou de um
// conteúdo de envio ({ image, video, ... }), usado no chat do painel.
function contentKind(payload) {
  const node = unwrap(payload);
  const source = Object.keys(node).length ? node : (payload || {});
  if (source.imageMessage || source.image) return 'imagem';
  if (source.videoMessage || source.video || source.ptvMessage) return 'vídeo';
  if (source.audioMessage || source.audio) return 'áudio';
  if (source.stickerMessage || source.sticker) return 'figurinha';
  if (source.documentMessage || source.document) return 'documento';
  return 'texto';
}

function outgoingText(content) {
  if (typeof content === 'string') return content;
  if (!content || typeof content !== 'object') return '';
  return content.text || content.caption || '';
}

export { unwrap, extractText, contextInfo, quotedText, isIgnorableContent, contentKind, outgoingText };
export default { unwrap, extractText, contextInfo, quotedText, isIgnorableContent, contentKind, outgoingText };
