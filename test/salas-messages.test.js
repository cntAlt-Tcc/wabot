import test from 'node:test';
import assert from 'node:assert/strict';
import {
  listaJogadores,
  logCriacao,
  logResultado,
  modoSemArgumento,
  menuSalas,
  novoJogador,
  resultado,
  salaCriada,
  saldo,
  statusSala
} from '../src/utils/salas-messages.js';

const room = {
  roomId: '12345678',
  sessionId: 'sess-abc',
  password: '1234',
  mode: 1,
  groupJid: '1203630@g.us',
  groupName: 'Grupo X',
  creatorNumber: '5511915356602',
  createdAt: '2026-12-04T23:45:10.000Z'
};

test('sala criada mostra id, senha, modo e nunca o session_id', () => {
  const text = salaCriada({ room });
  assert.match(text, /SALA CRIADA/);
  assert.match(text, /ID: 12345678/);
  assert.match(text, /Senha: 1234/);
  assert.match(text, /Modo: Apostado Sem Carregamento/);
  assert.doesNotMatch(text, /sess-abc/);
});

test('modo sem argumento lista os 14 modos e o exemplo', () => {
  const text = modoSemArgumento('.');
  assert.match(text, /\.sala \[modo\] \[senha\]/);
  assert.match(text, /\.sala 1 1234/);
  assert.match(text, /14\. Apostado Gelo Infinito M3/);
});

test('menu de salas mostra todos os comandos', () => {
  const text = menuSalas('.');
  for (const command of ['sala', 'go', 'statussala', 'jogadores', 'kick', 'encerrar', 'resultado', 'saldosalas']) {
    assert.match(text, new RegExp(`\\.${command}`));
  }
});

test('novo jogador traz dados reais e marca loadout pendente', () => {
  const text = novoJogador({
    room,
    total: 3,
    player: {
      uid: '1234567890',
      nickname: 'Player',
      team: 1,
      platform: 'Mobile',
      loadout: { status: 'pending' }
    }
  });
  assert.match(text, /NOVO JOGADOR/);
  assert.match(text, /Nick: Player/);
  assert.match(text, /UID: 1234567890/);
  assert.match(text, /Sala: 12345678/);
  assert.match(text, /Jogadores: 3\/8/);
  assert.match(text, /Aguardando sincronização/);
});

test('status e lista de jogadores usam os dados da API', () => {
  const status = statusSala({ room: { ...room, state: 'waiting' }, players: 5, spectators: 0 });
  assert.match(status, /Status: Aguardando jogadores/);
  assert.match(status, /Jogadores: 5\/8/);

  const lista = listaJogadores({
    room,
    players: [
      { uid: '1', nickname: 'Player', team: 1, platform: 'Mobile' },
      { uid: '2', nickname: 'Rival', team: 2, platform: 'Emulador' }
    ]
  });
  assert.match(lista, /Total: 2\/8/);
  assert.match(lista, /Rival/);
  assert.match(lista, /Emulador/);
});

test('resultado lista vencedor, mvp e todos os jogadores', () => {
  const text = resultado({
    room,
    result: {
      finished: true,
      winner_team: 1,
      winners: ['Player'],
      mvp: { nickname: 'Player', kills: 7 },
      players: [
        { nickname: 'Player', kills: 7, damage: 1840, headshots: 3, wins: 1, matches: 1 },
        { nickname: 'Rival', kills: 4, damage: 1120, headshots: 1, wins: 0, matches: 1 }
      ]
    }
  });
  assert.match(text, /Time vencedor: 1/);
  assert.match(text, /MVP DA PARTIDA/);
  assert.match(text, /Kills: 7/);
  assert.match(text, /Dano: 1120/);
});

test('saldo mostra ilimitado quando a conta é unlimited', () => {
  assert.match(saldo({ account: { unlimited: true, status: 'Ativa' } }), /Créditos: Ilimitado/);
  assert.match(saldo({ account: { credits: 42 } }), /Créditos: 42/);
});

test('log de criação inclui criador, grupo e créditos', () => {
  const text = logCriacao({ room, user: 'Dono', groupName: 'Grupo X', credits: 41 });
  assert.match(text, /NOVA SALA CRIADA/);
  assert.match(text, /Criador: Dono/);
  assert.match(text, /Grupo de origem: Grupo X/);
  assert.match(text, /Créditos restantes: 41/);
});

test('log de resultado lista todos os jogadores', () => {
  const text = logResultado({
    room,
    result: {
      winner_team: 1,
      mvp: { nickname: 'Player', kills: 7 },
      players: [
        { nickname: 'Player', uid: '1', team: 1, kills: 7, damage: 1840, headshots: 3 },
        { nickname: 'Rival', uid: '2', team: 2, kills: 4, damage: 1120, headshots: 1 }
      ]
    }
  });
  assert.match(text, /LOG DE RESULTADO/);
  assert.match(text, /MVP: Player/);
  assert.match(text, /MVP: Sim/);
  assert.match(text, /MVP: Não/);
});
