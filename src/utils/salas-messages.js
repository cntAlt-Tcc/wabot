import { modeName, stateLabel } from '../rooms.js';
import { PLAYER_KEYS, normalizeResult, pick } from './salas-result.js';

const TOP = '╭━─━─────────────━─━╮';
const BOTTOM = '╰━─━─────────────━─━╯';

export function box(title) {
  return [TOP, `┃  ${title}`, BOTTOM].join('\n');
}

/** Cartão no formato `╭─「 TÍTULO 」` com linhas `├ ...`. */
export function card(title, lines, footer) {
  const body = lines.filter(Boolean).map(line => (line.startsWith('├') || line.startsWith('│') ? line : `├ ${line}`));
  const parts = [`╭─「 ${title} 」`, '│', ...body];
  if (footer) parts.push('│', `╰─ ${footer}`);
  else parts.push('│', '╰─────────────────');
  return parts.join('\n');
}

export function playerName(player) {
  const name = player?.nickname || player?.nick || player?.name;
  if (name) return name;
  const uid = player?.uid || player?.player_uid || player?.id;
  return uid ? `UID ${uid}` : 'Jogador sem nome';
}

/**
 * Time/slot só existem depois que a partida começa; antes disso a API manda 0,
 * que aparecia como "Time: 0" no cartão.
 */
function slotLabel(value, room) {
  if (value === undefined || value === null) return '—';
  if (Number(value) === 0 && room?.state !== 'started') return 'Aguardando';
  return String(value);
}

export function playerLine(player, room) {
  return [
    `Nick: ${playerName(player)}`,
    `UID: ${player?.uid || '—'}`,
    `Time: ${slotLabel(pick(player, PLAYER_KEYS.team), room)}`,
    `Slot: ${slotLabel(pick(player, PLAYER_KEYS.slot), room)}`,
    `Plataforma: ${player?.platform || 'Não identificado'}`
  ];
}

export function loadoutLines(player) {
  if (player?.loadout?.status === 'pending') return ['Personagem: Aguardando sincronização', 'Pet: Aguardando sincronização'];
  const character = player?.loadout?.character || player?.character || 'Não identificado';
  const pet = player?.loadout?.pet || player?.pet || 'Não identificado';
  const abilities = player?.loadout?.abilities || player?.abilities;
  const lines = [`Personagem: ${character}`, `Pet: ${pet}`];
  if (abilities) lines.push(`Habilidades: ${Array.isArray(abilities) ? abilities.join(', ') : abilities}`);
  return lines;
}

export function salaCriada({ room, mode, players = 0, maxPlayers = 8 }) {
  return card('SALA CRIADA', [
    `ID: ${room.roomId}`,
    `Senha: ${room.password}`,
    `Modo: ${mode || modeName(room.mode)}`,
    `Jogadores: ${players}/${maxPlayers}`
  ], 'Aguardando jogadores...');
}

export function novoJogador({ player, room, total, maxPlayers = 8 }) {
  return [
    box('v$ync / Sala Atualizada'),
    '',
    card('NOVO JOGADOR', [
      ...playerLine(player, room),
      '',
      ...loadoutLines(player),
      '',
      `Sala: ${room.roomId}`,
      `Jogadores: ${total}/${maxPlayers}`
    ], 'Jogador conectado à sala.')
  ].join('\n');
}

export function statusSala({ room, players = 0, spectators = 0, maxPlayers = 8 }) {
  return card('STATUS DA SALA', [
    `ID: ${room.roomId}`,
    `Modo: ${modeName(room.mode)}`,
    `Status: ${stateLabel(room.state)}`,
    `Jogadores: ${players}/${maxPlayers}`,
    `Espectadores: ${spectators}`
  ], 'Atualização concluída.');
}

export function listaJogadores({ room, players = [], maxPlayers = 8 }) {
  const blocks = players.map((player, index) => [
    `${index + 1}. ${playerName(player)}`,
    `  ├ UID: ${player?.uid || '—'}`,
    `  ├ Time: ${slotLabel(pick(player, PLAYER_KEYS.team), room)}`,
    `  ├ Slot: ${slotLabel(pick(player, PLAYER_KEYS.slot), room)}`,
    `  └ Plataforma: ${player?.platform || 'Não identificado'}`
  ].join('\n'));

  const lines = [`├ Sala: ${room.roomId}`, `├ Total: ${players.length}/${maxPlayers}`];
  if (blocks.length) lines.push('│', ...blocks.flatMap(block => block.split('\n').map((line, i) => (i === 0 ? `├ ${line}` : `│ ${line}`))));
  return card('JOGADORES DA SALA', lines, 'Lista atualizada.');
}

export function jogadorExpulso({ room, player, uid }) {
  return card('JOGADOR EXPULSO', [
    `Sala: ${room.roomId}`,
    `Jogador: ${player ? playerName(player) : '—'}`,
    `UID: ${uid}`
  ], 'Jogador removido da sala.');
}

export function partidaIniciada({ room }) {
  return card('PARTIDA INICIADA', [
    `Sala: ${room.roomId}`,
    `Status: ${stateLabel(room.state || 'started')}`
  ], 'Bom jogo!');
}

export function salaEncerrada({ room }) {
  return card('SALA ENCERRADA', [
    `ID: ${room.roomId}`,
    `Status: ${stateLabel('closed')}`
  ], 'Sala liberada com sucesso.');
}

export function saldo({ account }) {
  const unlimited = account?.unlimited === true;
  return card('SALDO DE SALAS', [
    `Conta: ${account?.name || account?.username || 'Integração'}`,
    `Créditos: ${unlimited ? 'Ilimitado' : (account?.credits ?? account?.balance ?? 0)}`,
    `Status: ${account?.status || 'Ativa'}`
  ], 'Consulta concluída.');
}

function treeLines(entries) {
  return entries.map((entry, index) => `  ${index === entries.length - 1 ? '└' : '├'} ${entry}`);
}

/** Só mostra a estatística que a API mandou: 0 inventado confunde mais que ajuda. */
function playerStats(player) {
  return [
    player.kills === null ? null : `Kills: ${player.kills}`,
    player.damage === null ? null : `Dano: ${player.damage}`,
    player.headshots === null ? null : `Headshots: ${player.headshots}`,
    player.wins === null ? null : `Vitórias: ${player.wins}`,
    player.matches === null ? null : `Partidas: ${player.matches}`
  ].filter(Boolean);
}

export function resultado({ room, result }) {
  const data = normalizeResult(result);
  const winnerNames = data.winners.map(playerName).filter(Boolean).join(', ') || 'Não informado';
  const mvp = data.mvp;

  const mvpLines = [
    `Jogador: ${mvp ? playerName(mvp) : 'Não informado'}`,
    `Kills: ${mvp?.kills ?? 0}`
  ];
  if (mvp?.derived) mvpLines.push('(maior placar da sala)');

  const statBlocks = data.players.map((player, index) => [
    `${index + 1}. ${playerName(player)}`,
    ...treeLines(playerStats(player))
  ].join('\n'));

  return [
    box('RESULTADO DA PARTIDA'),
    '',
    card('VENCEDOR', [
      `Time vencedor: ${data.winnerTeam ?? 'Não informado'}`,
      `Jogadores: ${winnerNames}`
    ]),
    '',
    card('MVP DA PARTIDA', mvpLines),
    '',
    card('ESTATÍSTICAS', statBlocks.length
      ? statBlocks.flatMap(block => block.split('\n').map((line, i) => (i === 0 ? `├ ${line}` : `│ ${line}`)))
      : ['Nenhuma estatística retornada.'], 'Resultado finalizado.')
  ].join('\n');
}

/**
 * ID da sala dentro do texto de uma mensagem do v$ync: vale tanto o cartão
 * "SALA CRIADA" (`ID: 383674069`) quanto o "NOVO JOGADOR" (`Sala: 383674069`).
 */
export function roomIdFromText(text) {
  const match = String(text || '').match(/(?:^|\s)(?:ID|Sala)\s*[:：]\s*(\d{4,})/i);
  return match ? match[1] : null;
}

/** Comando em negrito+itálico, igual ao padrão dos outros menus. */
function destaque(comando) {
  return `*_${comando}_*`;
}

export function modoSemArgumento(prefix) {
  const modes = [
    '1. Apostado Sem Carregamento',
    '2. Apostado Com Carregamento',
    '3. Apostado Gelo Infinito',
    '4. Só Capa',
    '5. Full UMP e XM8',
    '6. Gelo + Capa',
    '7. Soco',
    '8. Tático',
    '9. Speed',
    '10. Granada',
    '11. Apostado Sem Carregamento M2',
    '12. Apostado Sem Carregamento M3',
    '13. Apostado Gelo Infinito M2',
    '14. Apostado Gelo Infinito M3'
  ];
  return [
    box('v$ync / Sistema de Salas'),
    '',
    [
      TOP,
      '╰╮ 🎮 Criação de Salas',
      TOP,
      '┃',
      `┃ ⤷ "${destaque(`${prefix}sala [modo] [senha]`)}"`,
      '┃',
      '┃ Exemplo:',
      `┃ ⤷ "${prefix}sala 1 1234"`,
      '┃',
      BOTTOM
    ].join('\n'),
    '',
    [TOP, '╰╮ 📋 Modos Disponíveis', TOP, ...modes.map(mode => `┃ ${mode}`), BOTTOM].join('\n'),
    '',
    'Informe o número do modo e a senha desejada para criar sua sala.'
  ].join('\n');
}

export function menuSalas(prefix) {
  return [
    box('v$ync / Sistema de Salas'),
    '',
    [TOP, '╰╮ 🎮 Criação de Salas', TOP, `┃⤷ ${destaque(`${prefix}sala [modo] [senha]`)}`, BOTTOM].join('\n'),
    '',
    [
      TOP, '╰╮ ⚙️ Gerenciamento', TOP,
      `┃⤷ ${destaque(`${prefix}go [sala]`)}`,
      `┃⤷ ${destaque(`${prefix}statussala [sala]`)}`,
      `┃⤷ ${destaque(`${prefix}jogadores [sala]`)}`,
      `┃⤷ ${destaque(`${prefix}kick [sala] [uid]`)}`,
      `┃⤷ ${destaque(`${prefix}encerrar [sala]`)}`,
      BOTTOM
    ].join('\n'),
    '',
    [
      TOP, '╰╮ 📊 Resultados', TOP,
      `┃⤷ ${destaque(`${prefix}resultado [sala]`)}`,
      `┃⤷ ${destaque(`${prefix}saldosalas`)}`,
      BOTTOM
    ].join('\n')
  ].join('\n');
}

export function logCriacao({ room, user, groupName, credits }) {
  const date = new Date(room.createdAt || Date.now());
  return [
    box('v$ync / LOG DE SALAS'),
    '',
    card('NOVA SALA CRIADA', [
      `Sala: ${room.roomId}`,
      `Senha: ${room.password}`,
      `Modo: ${modeName(room.mode)}`,
      `Jogadores: 0/8`,
      '',
      `Criador: ${user || '—'}`,
      `UID do criador: ${room.creatorNumber || '—'}`,
      `Grupo de origem: ${groupName || room.groupJid || '—'}`,
      `Data: ${date.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`,
      `Horário: ${date.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`,
      ...(credits === undefined || credits === null ? [] : ['', `Créditos restantes: ${credits}`])
    ], 'Sala registrada nos logs.')
  ].join('\n');
}

export function logJogador({ room, player, total, groupName }) {
  return card('JOGADOR ENTROU', [
    `Sala: ${room.roomId}`,
    `Nick: ${playerName(player)}`,
    `UID: ${player?.uid || '—'}`,
    `Time: ${player?.team ?? '—'}`,
    `Plataforma: ${player?.platform || 'Não identificado'}`,
    ...loadoutLines(player),
    `Jogadores: ${total}/8`,
    `Grupo de origem: ${groupName || room.groupJid || '—'}`
  ], 'Entrada registrada.');
}

export function logPartida({ room, user, players, groupName }) {
  return card('PARTIDA INICIADA', [
    `Sala: ${room.roomId}`,
    `Modo: ${modeName(room.mode)}`,
    `Criador: ${user || '—'}`,
    `Jogadores: ${players}/8`,
    `Grupo de origem: ${groupName || room.groupJid || '—'}`
  ], 'GO confirmado pela API.');
}

export function logKick({ room, player, uid, admin, groupName }) {
  const now = new Date();
  return card('JOGADOR EXPULSO', [
    `Sala: ${room.roomId}`,
    `Jogador: ${player ? playerName(player) : '—'}`,
    `UID: ${uid}`,
    `Administrador: ${admin || '—'}`,
    `Grupo de origem: ${groupName || room.groupJid || '—'}`,
    `Data: ${now.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`,
    `Horário: ${now.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`
  ], 'Expulsão registrada.');
}

export function logEncerramento({ room, user, groupName }) {
  const now = new Date();
  return card('SALA ENCERRADA', [
    `ID: ${room.roomId}`,
    `Criador: ${room.creatorNumber || '—'}`,
    `Responsável: ${user || '—'}`,
    `Grupo de origem: ${groupName || room.groupJid || '—'}`,
    `Data: ${now.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`,
    `Horário: ${now.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`
  ], 'Encerramento confirmado pela API.');
}

export function logResultado({ room, result, groupName }) {
  const data = normalizeResult(result);
  const mvp = data.mvp;
  const blocks = data.players.map(player => [
    playerName(player),
    `  ├ UID: ${player?.uid || '—'}`,
    `  ├ Time: ${slotLabel(player?.team, { ...room, state: 'started' })}`,
    ...playerStats(player).map(stat => `  ├ ${stat}`),
    `  └ MVP: ${mvp && playerName(player) === playerName(mvp) ? 'Sim' : 'Não'}`
  ].join('\n'));

  return [
    box('v$ync / LOG DE RESULTADO'),
    '',
    card('PARTIDA FINALIZADA', [
      `Sala: ${room.roomId}`,
      `Modo: ${modeName(room.mode)}`,
      `Grupo de origem: ${groupName || room.groupJid || '—'}`,
      '',
      `Vencedor: Time ${data.winnerTeam ?? '—'}`,
      `MVP: ${mvp ? playerName(mvp) : '—'}`,
      `Kills do MVP: ${mvp?.kills ?? 0}`
    ]),
    '',
    card('ESTATÍSTICAS DOS JOGADORES',
      blocks.flatMap(block => block.split('\n').map((line, i) => (i === 0 ? `├ ${line}` : `│ ${line}`))),
      'Resultado registrado com sucesso.')
  ].join('\n');
}

export default {
  box,
  card,
  salaCriada,
  novoJogador,
  statusSala,
  listaJogadores,
  jogadorExpulso,
  partidaIniciada,
  salaEncerrada,
  saldo,
  resultado,
  roomIdFromText,
  modoSemArgumento,
  menuSalas,
  logCriacao,
  logJogador,
  logPartida,
  logKick,
  logEncerramento,
  logResultado
};
