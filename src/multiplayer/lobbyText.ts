import { BLINDS, type LobbyTable } from '../protocol/messages';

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
