import test from 'node:test';
import assert from 'node:assert/strict';
import { renderMenu, commandItems } from '../src/utils/menu.js';

test('menu usa a moldura do bot de referência', () => {
  const texto = renderMenu({
    botName: 'WaBot',
    userName: 'Vitor',
    sections: [{ title: 'MENU PRINCIPAL', items: ['.menumemb', '.menuadm'] }]
  });

  assert.match(texto, /╭┈⊰ 🌸 『 \*WaBot\* 』/);
  assert.match(texto, /┊Olá, \*Vitor\*!/);
  assert.match(texto, /╭┈❪🍧ฺꕸ▸ \*MENU PRINCIPAL\*/);
  assert.match(texto, /┊•\.̇𖥨֗🍓⭟\.menumemb/);
  assert.match(texto, /╰─┈┈┈┈┈◜❁◞┈┈┈┈┈─╯/);
});

test('seção vazia não aparece', () => {
  const texto = renderMenu({
    botName: 'WaBot',
    userName: 'Vitor',
    sections: [{ title: 'VAZIA', items: [] }, { title: 'CHEIA', items: ['.ping'] }]
  });
  assert.ok(!texto.includes('VAZIA'));
  assert.ok(texto.includes('CHEIA'));
});

test('itens vêm do registro, sem o próprio menu', () => {
  const registry = {
    list: [
      { name: 'ping', scope: 'member', aliases: ['ping'] },
      { name: 'menu', scope: 'member', aliases: ['menu', 'ajuda'] },
      { name: 'ban', scope: 'admin', aliases: ['ban'] }
    ]
  };
  assert.deepEqual(commandItems(registry, 'member', '/'), ['/ping']);
  assert.deepEqual(commandItems(registry, 'admin', '.'), ['.ban']);
});
