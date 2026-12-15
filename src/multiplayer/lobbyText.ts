import { BLINDS, type BlindsPreset, type LobbyTable } from '../protocol/messages';

const money = (n: number) => `$${n.toLocaleString()}`;

/** How one open Table reads in the Lobby list. */
export const lobbyRow = (t: LobbyTable) => {
  const b = BLINDS[t.blinds];
  const full = t.players >= t.seats;
  return {
    title: t.host ? `${t.host}'s table` : 'Open table',
    status: t.status === 'playing' ? 'Playing' : 'Waiting to start',
    detail: [
      `${t.players} of ${t.seats} seats`,
      `${money(b.smallBlind)}/${money(b.bigBlind)}`,
      `${money(b.bigBlind * 100)} buy-in`,
    ].join(' · '),
    action: full ? 'Full' : 'Join',
    full,
  };
};

export type StakesFilter = 'all' | BlindsPreset;
export type LobbySort = 'default' | 'stakes-asc' | 'stakes-desc' | 'players-asc' | 'players-desc';

/** The Lobby list after the stakes tab, the hide-full switch and the chosen sort. Sorting is stable. */
export const visibleTables = (
  tables: LobbyTable[],
  opts: { stakes: StakesFilter; hideFull: boolean; sort: LobbySort },
): LobbyTable[] => {
  const shown = tables.filter(
    (t) => (opts.stakes === 'all' || t.blinds === opts.stakes) && !(opts.hideFull && t.players >= t.seats),
  );
  const bb = (t: LobbyTable) => BLINDS[t.blinds].bigBlind;
  const by: Record<LobbySort, (a: LobbyTable, b: LobbyTable) => number> = {
    // Someone sitting alone wants an opponent: show them first, then the busiest tables.
    default: (a, b) => Number(a.status === 'playing') - Number(b.status === 'playing') || b.players - a.players,
    'stakes-asc': (a, b) => bb(a) - bb(b),
    'stakes-desc': (a, b) => bb(b) - bb(a),
    'players-asc': (a, b) => a.players - b.players,
    'players-desc': (a, b) => b.players - a.players,
  };
  return [...shown].sort(by[opts.sort]);
};
