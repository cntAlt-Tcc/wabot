import test from 'node:test';
import assert from 'node:assert/strict';
import { deletedPlan, hasBlockedLink, hasMedia } from '../src/utils/moderation.js';

test('anti-link pega os links que o WhatsApp espalha', () => {
  const links = [
    'olha https://exemplo.com',
    'www.site.com.br',
    'entra no grupo chat.whatsapp.com/ABC123',
    'me chama wa.me/5511999999999',
    't.me/canal',
    'discord.gg/abc',
    'instagram.com/perfil',
    'youtu.be/xyz'
  ];
  for (const text of links) assert.equal(hasBlockedLink(text), true, text);
});

test('anti-link não bloqueia conversa normal', () => {
  for (const text of ['bom dia', 'vamos jogar às 20h', 'comprei 2 caixas', '', null]) {
    assert.equal(hasBlockedLink(text), false, String(text));
  }
});

test('anti-apagar encaminha imagem, vídeo e áudio', () => {
  for (const key of ['imageMessage', 'videoMessage', 'audioMessage', 'documentMessage', 'stickerMessage']) {
    const message = { [key]: { mimetype: 'x' } };
    assert.equal(hasMedia(message), true, key);
    const plan = deletedPlan({ number: '5511', key: { id: '1' }, message, text: '' });
    assert.ok(plan.forward, `${key} precisa ser encaminhado`);
    assert.match(plan.text, /MENSAGEM APAGADA/);
  }
});

test('anti-apagar mantém o texto no aviso quando não há mídia', () => {
  const plan = deletedPlan({ number: '5511', key: { id: '1' }, message: { conversation: 'oi' }, text: 'oi' });
  assert.equal(plan.forward, null);
  assert.match(plan.text, /oi/);
});
