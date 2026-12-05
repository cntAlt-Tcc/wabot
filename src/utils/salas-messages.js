import { modeName, stateLabel } from '../rooms.js';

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
  return player?.nickname || player?.nick || player?.name || 'Jogador';
}

export function playerLine(player) {
  const rows = [
    `Nick: ${playerName(player)}`,
    `UID: ${player?.uid || '—'}`,
    `Time: ${player?.team ?? '—'}`,
    `Plataforma: ${player?.platform || 'Não identificado'}`
  ];
  if (player?.slot !== undefined && player?.slot !== null) rows.splice(3, 0, `Slot: ${player.slot}`);
  return rows;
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
      ...playerLine(player),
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
    `  ├ Time: ${player?.team ?? '—'}`,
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

export function resultado({ room, result }) {
  const winners = result?.winners || [];
  const winnerTeam = result?.winner_team ?? result?.winnerTeam ?? winners[0]?.team;
  const mvp = result?.mvp;
  const players = result?.players || [];

  const winnerNames = (Array.isArray(winners) ? winners : [winners])
    .filter(Boolean)
    .map(winner => (typeof winner === 'string' ? winner : playerName(winner)))
    .join(', ') || 'Não identificado';

  const statBlocks = players.map((player, index) => [
    `${index + 1}. ${playerName(player)}`,
    `  ├ Kills: ${player?.kills ?? 0}`,
    `  ├ Dano: ${player?.damage ?? 0}`,
    `  ├ Headshots: ${player?.headshots ?? 0}`,
    `  ├ Vitórias: ${player?.wins ?? 0}`,
    `  └ Partidas: ${player?.matches ?? 0}`
  ].join('\n'));

  return [
    box('RESULTADO DA PARTIDA'),
    '',
    card('VENCEDOR', [`Time vencedor: ${winnerTeam ?? 'Não identificado'}`, `Jogadores: ${winnerNames}`]),
    '',
    card('MVP DA PARTIDA', [
      `Jogador: ${mvp ? playerName(mvp) : 'Não identificado'}`,
      `Kills: ${mvp?.kills ?? 0}`
    ]),
    '',
    card('ESTATÍSTICAS', statBlocks.length
      ? statBlocks.flatMap(block => block.split('\n').map((line, i) => (i === 0 ? `├ ${line}` : `│ ${line}`)))
      : ['Nenhuma estatística retornada.'], 'Resultado finalizado.')
  ].join('\n');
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
  const players = result?.players || [];
  const mvp = result?.mvp;
  const blocks = players.map(player => [
    playerName(player),
    `  ├ UID: ${player?.uid || '—'}`,
    `  ├ Time: ${player?.team ?? '—'}`,
    `  ├ Kills: ${player?.kills ?? 0}`,
    `  ├ Dano: ${player?.damage ?? 0}`,
    `  ├ Headshots: ${player?.headshots ?? 0}`,
    `  └ MVP: ${playerName(player) === playerName(mvp) ? 'Sim' : 'Não'}`
  ].join('\n'));

  return [
    box('v$ync / LOG DE RESULTADO'),
    '',
    card('PARTIDA FINALIZADA', [
      `Sala: ${room.roomId}`,
      `Modo: ${modeName(room.mode)}`,
      `Grupo de origem: ${groupName || room.groupJid || '—'}`,
      '',
      `Vencedor: Time ${result?.winner_team ?? result?.winnerTeam ?? '—'}`,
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
  modoSemArgumento,
  menuSalas,
  logCriacao,
  logJogador,
  logPartida,
  logKick,
  logEncerramento,
  logResultado
};
