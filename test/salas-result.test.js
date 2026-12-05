import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeResult,
  resultIsReady,
  unwrapResult
} from '../src/utils/salas-result.js';
import { novoJogador, resultado, roomIdFromText } from '../src/utils/salas-messages.js';

const room = { roomId: '383674069', sessionId: 'sess', mode: 5, groupJid: '1203@g.us' };

test('desembrulha o placar quando a API aninha em data/result', () => {
  const payload = { data: { finished: true, players: [{ uid: '1' }] } };
  assert.equal(unwrapResult(payload).finished, true);
  assert.equal(normalizeResult(payload).players.length, 1);
});

test('aceita os apelidos de campo que a API usa no placar', () => {
  const data = normalizeResult({
    finished: true,
    winner_team: 2,
    players: [
      { player_uid: '1', nick: 'A', team_id: 1, kills: 7, damage_dealt: 1840, total_headshots: 6, total_wins: 3, matches_played: 9 },
      { player_uid: '2', nick: 'B', team_id: 2, kills: 2 }
    ]
  });

  assert.deepEqual(data.players[0], {
    uid: '1',
    nickname: 'A',
    team: 1,
    slot: null,
    platform: null,
    kills: 7,
    damage: 1840,
    headshots: 6,
    wins: 3,
    matches: 9,
    outcome: undefined,
    placement: null
  });
  assert.equal(data.winnerTeam, 2);
  // quem ficou sem estatística fica null (não vira 0 inventado)
  assert.equal(data.players[1].damage, null);
});

test('resolve o MVP quando a API manda só o uid', () => {
  const data = normalizeResult({
    finished: true,
    mvp_uid: '2',
    players: [
      { uid: '1', nickname: 'A', kills: 7 },
      { uid: '2', nickname: 'B', kills: 9 }
    ]
  });
  assert.equal(data.mvp.nickname, 'B');
  assert.equal(data.mvp.kills, 9);
});

test('sem MVP da API, assume o maior placar isolado', () => {
  const data = normalizeResult({
    finished: true,
    players: [
      { uid: '1', nickname: 'A', kills: 7 },
      { uid: '2', nickname: 'B', kills: 3 }
    ]
  });
  assert.equal(data.mvp.nickname, 'A');
  assert.equal(data.mvp.derived, true);
});

test('empate de kills não elege MVP', () => {
  const data = normalizeResult({
    players: [
      { uid: '1', nickname: 'A', kills: 4 },
      { uid: '2', nickname: 'B', kills: 4 }
    ]
  });
  assert.equal(data.mvp, null);
});

test('deduz o time vencedor pelo resultado de cada linha', () => {
  const data = normalizeResult({
    finished: true,
    players: [
      { uid: '1', nickname: 'A', team: 3, result: 'win' },
      { uid: '2', nickname: 'B', team: 3, result: 'win' },
      { uid: '3', nickname: 'C', team: 4, result: 'lose' }
    ]
  });
  assert.equal(data.winnerTeam, 3);
  assert.deepEqual(data.winners.map(player => player.nickname), ['A', 'B']);
});

test('resultIsReady só libera com placar ou finished', () => {
  assert.equal(resultIsReady(null), false);
  assert.equal(resultIsReady({ unavailable: true }), false);
  assert.equal(resultIsReady({ finished: false }), false);
  assert.equal(resultIsReady({ finished: true }), true);
  assert.equal(resultIsReady({ data: { players: [{ uid: '1' }] } }), true);
});

test('resultado mostra "Não informado" em vez de dados inventados', () => {
  const text = resultado({
    room,
    result: { finished: true, players: [{ uid: '1', nickname: 'A', kills: 7, headshots: 6 }] }
  });

  assert.match(text, /Time vencedor: Não informado/);
  assert.doesNotMatch(text, /Não identificado/);
  assert.match(text, /Jogador: A/);
  assert.match(text, /Kills: 7/);
  assert.match(text, /Headshots: 6/);
  // dano/vitórias/partidas não vieram: não aparecem como 0
  assert.doesNotMatch(text, /Dano:/);
  assert.doesNotMatch(text, /Partidas:/);
  assert.doesNotMatch(text, /Vitórias:/);
});

test('resultado mostra time vencedor e estatísticas completas', () => {
  const text = resultado({
    room,
    result: {
      data: {
        finished: true,
        winner_team: 1,
        players: [
          { uid: '1', nickname: 'A', team: 1, kills: 7, damage: 1840, headshots: 3, wins: 1, matches: 1 }
        ]
      }
    }
  });

  assert.match(text, /Time vencedor: 1/);
  assert.match(text, /Jogadores: A/);
  assert.match(text, /Dano: 1840/);
  assert.match(text, /Partidas: 1/);
});

test('cartão de novo jogador não mostra time 0 antes da partida', () => {
  const waiting = novoJogador({
    room: { ...room, state: 'waiting' },
    total: 1,
    player: { uid: '1', nickname: 'A', team: 0, slot: 0 }
  });
  assert.match(waiting, /Time: Aguardando/);
  assert.match(waiting, /Slot: Aguardando/);

  const started = novoJogador({
    room: { ...room, state: 'started' },
    total: 1,
    player: { uid: '1', nickname: 'A', team: 2, slot: 5 }
  });
  assert.match(started, /Time: 2/);
  assert.match(started, /Slot: 5/);
});

test('lê o ID da sala tanto do cartão SALA CRIADA quanto do NOVO JOGADOR', () => {
  assert.equal(roomIdFromText('╭─「 SALA CRIADA 」\n├ ID: 383674069\n├ Senha: 00'), '383674069');
  assert.equal(roomIdFromText('├ Sala: 383674069\n├ Jogadores: 2/8'), '383674069');
  assert.equal(roomIdFromText('├ Jogadores: 2/8'), null);
  assert.equal(roomIdFromText(''), null);
});

test('mensagem marcada com o cartão entrega o ID para o .go', async () => {
  const { quotedText } = await import('../src/utils/message.js');
  const card = [
    '╭─「 NOVO JOGADOR 」',
    '│',
    "├ Nick: DeadInsidе'",
    '├ UID: 2333486016',
    '├ Time: Aguardando',
    '├ Slot: 1',
    '├ Sala: 383742141',
    '├ Jogadores: 2/8'
  ].join('\n');
  const message = {
    message: { extendedTextMessage: { text: '.go', contextInfo: { quotedMessage: { conversation: card } } } }
  };
  assert.equal(roomIdFromText(quotedText(message)), '383742141');
  // o UID não pode ser confundido com o ID da sala
  assert.equal(roomIdFromText("├ UID: 2333486016"), null);
});
