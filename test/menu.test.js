import test from 'node:test';
import assert from 'node:assert/strict';
import { renderMenu, renderMainMenu, commandItems, commandSections, menuDetails } from '../src/utils/menu.js';

const registry = {
  list: [
    { name: 'ping', scope: 'member', aliases: ['ping'], usage: '{prefix}ping' },
    { name: 'menu', scope: 'member', aliases: ['menu', 'ajuda'], usage: '{prefix}menu' },
    { name: 'menumemb', scope: 'member', aliases: ['menumemb'], usage: '{prefix}menumemb' },
    { name: 'mute', scope: 'admin', aliases: ['mute'], usage: '{prefix}mute @membro' },
    { name: 'ban', scope: 'admin', aliases: ['ban'], usage: '{prefix}ban @membro' },
    { name: 'groupinfo', scope: 'admin', aliases: ['groupinfo'], usage: '{prefix}groupinfo' },
    { name: 'setprefix', scope: 'owner', aliases: ['setprefix'], usage: '{prefix}setprefix' }
  ]
};

test('menu principal usa o cabeçalho e a caixa com os três submenus', () => {
  const texto = renderMainMenu({
    botName: 'WaBot',
    ownerName: 'Vitor',
    userName: 'Ana',
    time: '21:54',
    ping: '~40ms',
    prefix: '.'
  });

  assert.match(texto, /^╭━─━─────────────━─━╮\n/);
  assert.match(texto, /┃ +\*_WaBot \/ By Vitor_\*\n/);
  assert.match(texto, /┃ +_21:54 \/ Ana \/ Ping: ~40ms_\n/);
  assert.match(texto, /╭━─━─────────────━─━╮\n┃\.menudono \| \.menumemb \| \.menuadm\n╰━─━─────────────━─━╯$/);
});

test('submenu usa título de categoria com subtítulo e itens ⤷', () => {
  const texto = renderMenu({
    botName: 'WaBot',
    ownerName: 'Vitor',
    userName: 'Ana',
    time: '21:54',
    ping: '~40ms',
    sections: commandSections(registry, 'owner', '.')
  });

  assert.match(texto, /╭━─━─────────────━─━╮\n╰╮ _🩸PERSONALIZAÇÃO \/ Sync_\n╭━─━─────────────━─━╮\n┃⤷ \.setprefix/);
  assert.match(texto, /┃⤷ \.setprefix\n╰━─━─────────────━─━╯/);
  // sem caixa de atalhos
  assert.doesNotMatch(texto, /┃\.menudono \|/);
});

test('seção vazia não aparece', () => {
  const texto = renderMenu({
    botName: 'WaBot',
    userName: 'Ana',
    sections: [{ title: 'VAZIA', items: [] }, { title: 'CHEIA', items: ['.ping'] }]
  });
  assert.ok(!texto.includes('VAZIA'));
  assert.ok(texto.includes('CHEIA'));
});

test('itens vêm do registro, sem os comandos de menu', () => {
  assert.deepEqual(commandItems(registry, 'member', '/'), ['/ping']);
  assert.deepEqual(commandItems(registry, 'admin', '.'), ['.mute @membro', '.ban @membro', '.groupinfo']);
  assert.deepEqual(commandItems(registry, 'owner', '.'), ['.setprefix']);
});

test('submenus agrupam por categoria e omitem descrições', () => {
  const sections = commandSections(registry, 'admin', '.');
  assert.deepEqual(sections.map(section => section.title), ['GERENCIAMENTO DE MEMBROS', 'INFORMAÇÕES DO GRUPO']);
  assert.deepEqual(sections[0].items, ['.mute @membro', '.ban @membro']);

  const menu = renderMenu({ botName: 'WaBot', userName: 'Ana', sections });
  assert.match(menu, /┃⤷ \.mute @membro/);
});

test('menu inclui horário brasileiro e ping aproximado da mensagem recebida', () => {
  const details = menuDetails({
    pushName: 'Ana',
    message: { messageTimestamp: 1_700_000_000 },
    now: new Date(1_700_000_000_125)
  });
  assert.deepEqual(details, { userName: 'Ana', time: '19:13', ping: '~125ms' });
});
