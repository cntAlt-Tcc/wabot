import test from 'node:test';
import assert from 'node:assert/strict';
import { renderMenu, commandItems, commandSections, menuDetails } from '../src/utils/menu.js';

test('menu principal usa o cabeçalho centralizado e a caixa de navegação', () => {
  const texto = renderMenu({
    botName: 'WaBot',
    ownerName: 'Vitor',
    userName: 'Vitor',
    time: '21:54',
    ping: '~40ms',
    sections: [],
    navigation: ['.menudono', '.menumemb', '.menuadm']
  });

  assert.match(texto, /╭━─━─────────────━─━╮/);
  assert.match(texto, /┃ *\*_WaBot \/ By Vitor_/);
  assert.match(texto, /_21:54 \/ Vitor \/ Ping: ~40ms_/);
  assert.match(texto, /╰╮ _🗂️MENUS_/);
  assert.match(texto, /┃⤷ \.menudono\n┃⤷ \.menumemb\n┃⤷ \.menuadm/);
  assert.equal((texto.match(/╭━─━─────────────━─━╮/g) || []).length, 3);
});

test('seção vazia não aparece', () => {
  const texto = renderMenu({
    botName: 'WaBot',
    userName: 'Vitor',
    sections: [{ title: 'VAZIA', items: [] }, { title: 'CHEIA', items: ['.ping'] }]
  });
  assert.ok(!texto.includes('VAZIA'));
  assert.ok(texto.includes('CHEIA'));
  assert.equal((texto.match(/╭━─━─────────────━─━╮/g) || []).length, 3);
});

test('itens vêm do registro, sem o próprio menu nem atalhos de menus', () => {
  const registry = {
    list: [
      { name: 'ping', scope: 'member', aliases: ['ping'], description: 'Exibe a latência', usage: '{prefix}ping' },
      { name: 'menu', scope: 'member', aliases: ['menu', 'ajuda'] },
      { name: 'menumemb', scope: 'member', aliases: ['menumemb'] },
      { name: 'menuadm', scope: 'member', aliases: ['menuadm'] },
      { name: 'ban', scope: 'admin', aliases: ['ban'] }
    ]
  };
  assert.deepEqual(commandItems(registry, 'member', '/'), ['/ping']);
  assert.deepEqual(commandItems(registry, 'admin', '.'), ['.ban']);
});

test('submenus agrupam comandos em categorias e omitem descrições', () => {
  const sections = commandSections({
    list: [
      { name: 'mute', scope: 'admin', aliases: ['mute'], description: 'Silencia um membro', usage: '{prefix}mute @membro' },
      { name: 'groupinfo', scope: 'admin', aliases: ['groupinfo'], description: 'Exibe informações', usage: '{prefix}groupinfo' },
      { name: 'ban', scope: 'admin', aliases: ['ban'], description: 'Remove um membro', usage: '{prefix}ban @membro' }
    ]
  }, 'admin', '.');

  assert.deepEqual(sections.map(section => section.title), ['GERENCIAMENTO DE MEMBROS', 'INFORMAÇÕES DO GRUPO']);
  assert.deepEqual(sections[0].items, ['.mute @membro', '.ban @membro']);
  assert.deepEqual(sections[1].items, ['.groupinfo']);

  const menu = renderMenu({
    botName: 'WaBot',
    ownerName: 'Vitor',
    userName: 'Ana',
    time: '21:54',
    ping: '~40ms',
    sections
  });
  assert.equal((menu.match(/╭━─━─────────────━─━╮/g) || []).length, 5);
  assert.match(menu, /╰╮ _👥GERENCIAMENTO DE MEMBROS_/);
  assert.match(menu, /┃⤷ \.mute @membro/);
  assert.doesNotMatch(menu, /Silencia um membro|Remove um membro|Exibe informações/);
});

test('menu inclui horário brasileiro e ping aproximado da mensagem recebida', () => {
  const details = menuDetails({
    pushName: 'Ana',
    message: { messageTimestamp: 1_700_000_000 },
    now: new Date(1_700_000_000_125)
  });
  assert.deepEqual(details, { userName: 'Ana', time: '19:13', ping: '~125ms' });
});
