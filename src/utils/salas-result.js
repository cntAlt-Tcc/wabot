/** Campo presente em qualquer um dos nomes que a API já usou. */
export function pick(object, keys) {
  for (const key of keys) {
    const value = object?.[key];
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return undefined;
}

export function toNumber(value) {
  if (value === undefined || value === null || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

const PLAYER_NAME_KEYS = ['nickname', 'nick', 'name', 'player_name', 'playerName', 'display_name'];
const TEAM_KEYS = ['team', 'team_id', 'teamId', 'team_index', 'teamIndex', 'team_number'];
const SLOT_KEYS = ['slot', 'slot_id', 'slotId', 'slot_index', 'slotIndex', 'position_in_team'];

export const PLAYER_KEYS = { name: PLAYER_NAME_KEYS, team: TEAM_KEYS, slot: SLOT_KEYS };

/**
 * A resposta do `/result` chega às vezes embrulhada (`{ data: {...} }`,
 * `{ result: {...} }`) ou direta. Escolhe o nível que realmente tem o placar.
 */
export function unwrapResult(payload) {
  const candidates = [payload, payload?.data, payload?.result, payload?.data?.result];
  return candidates.find(candidate =>
    candidate
    && typeof candidate === 'object'
    && (Array.isArray(candidate.players)
      || Array.isArray(candidate?.players?.players)
      || candidate.finished !== undefined
      || candidate.winner_team !== undefined
      || candidate.mvp !== undefined)
  ) || payload || null;
}

export function normalizePlayer(player) {
  const name = pick(player, PLAYER_NAME_KEYS);
  return {
    uid: String(pick(player, ['uid', 'player_uid', 'playerUid', 'id']) ?? ''),
    nickname: name === undefined ? null : String(name),
    team: toNumber(pick(player, TEAM_KEYS)),
    slot: toNumber(pick(player, SLOT_KEYS)),
    platform: pick(player, ['platform', 'device', 'plataforma']) ?? null,
    kills: toNumber(pick(player, ['kills', 'kills_count', 'killsCount', 'total_kills'])),
    damage: toNumber(pick(player, ['damage', 'damage_dealt', 'damageDone', 'total_damage', 'dano'])),
    headshots: toNumber(pick(player, ['headshots', 'headshots_count', 'total_headshots', 'hs'])),
    wins: toNumber(pick(player, ['wins', 'victories', 'total_wins', 'vitorias'])),
    matches: toNumber(pick(player, ['matches', 'matches_played', 'total_matches', 'partidas'])),
    outcome: pick(player, ['result', 'outcome', 'status']),
    placement: toNumber(pick(player, ['placement', 'position', 'rank']))
  };
}

function playerList(payload) {
  const raw = Array.isArray(payload?.players)
    ? payload.players
    : Array.isArray(payload?.players?.players)
      ? payload.players.players
      : [];
  return raw.filter(Boolean).map(normalizePlayer);
}

const WIN_OUTCOMES = ['win', 'won', 'winner', 'victory', 'vitoria', 'vitória'];

function isWinnerLine(player) {
  return WIN_OUTCOMES.includes(String(player?.outcome || '').toLowerCase()) || player?.placement === 1;
}

/** Time vencedor informado direto; se não vier, deduz pelo resultado de cada linha. */
function winnerTeamOf(payload, players) {
  const direct = toNumber(pick(payload, ['winner_team', 'winning_team', 'winnerTeam', 'team_winner', 'winner_team_id']));
  if (direct !== null) return direct;

  const teams = new Set(players.filter(isWinnerLine).map(player => player.team).filter(team => team !== null));
  return teams.size === 1 ? [...teams][0] : null;
}

function resolveMvp(raw, players) {
  const uid = String(raw?.uid ?? raw?.player_uid ?? raw ?? '').trim();
  if (uid) {
    const found = players.find(player => player.uid === uid || player.nickname === uid);
    if (found) return found;
  }
  if (raw && typeof raw === 'object' && (raw.nickname || raw.nick || raw.name)) {
    const own = normalizePlayer(raw);
    const found = own.uid ? players.find(player => player.uid === own.uid) : null;
    return { ...found, ...Object.fromEntries(Object.entries(own).filter(([, value]) => value !== null && value !== '')) };
  }

  // Sem MVP explícito: só assume o maior placar quando ele é isolado.
  const ranked = players.filter(player => (player.kills ?? 0) > 0).sort((a, b) => b.kills - a.kills);
  if (ranked.length && ranked[0].kills !== ranked[1]?.kills) return { ...ranked[0], derived: true };
  return null;
}

function resolveWinners(payload, players, winnerTeam) {
  const raw = pick(payload, ['winners', 'winning_players', 'winner_players']);
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const named = list.map(entry => {
    if (typeof entry === 'string') {
      return players.find(player => player.uid === entry || player.nickname === entry) || { nickname: entry };
    }
    return normalizePlayer(entry);
  }).filter(entry => entry && (entry.nickname || entry.uid));

  if (named.length) return named;
  if (winnerTeam !== null) return players.filter(player => player.team === winnerTeam);
  return [];
}

/** Placar em formato único, aceite qualquer variação de campo da API. */
export function normalizeResult(payload) {
  const data = unwrapResult(payload);
  const players = playerList(data);
  const winnerTeam = winnerTeamOf(data, players);
  return {
    finished: data?.finished === true || String(data?.status || '').toLowerCase() === 'finished',
    players,
    winnerTeam,
    winners: resolveWinners(data, players, winnerTeam),
    mvp: resolveMvp(pick(data, ['mvp', 'mvp_player', 'mvpPlayer', 'best_player', 'mvp_uid', 'mvpUid']), players)
  };
}

/** A API já liberou o placar? (usado pelo monitor e pelo `.resultado`) */
export function resultIsReady(payload) {
  if (!payload || payload.unavailable) return false;
  const data = normalizeResult(payload);
  return data.finished || data.players.length > 0;
}

export default { pick, toNumber, unwrapResult, normalizePlayer, normalizeResult, resultIsReady, PLAYER_KEYS };
