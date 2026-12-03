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

export { unwrap, extractText, contextInfo, isIgnorableContent };
export default { unwrap, extractText, contextInfo, isIgnorableContent };
