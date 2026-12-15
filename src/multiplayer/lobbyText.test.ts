import { describe, expect, it } from 'vitest';
import { lobbyRow } from './lobbyText';

const base = { id: 'x', blinds: '1/2' as const, seats: 6, players: 2, host: 'Ann', status: 'waiting' as const };

describe('lobby rows', () => {
  it('names the table after its Host and says it is waiting', () => {
    expect(lobbyRow(base)).toEqual({
      title: "Ann's table",
      status: 'Waiting to start',
      detail: '2 of 6 seats · $1/$2 · $200 buy-in',
      action: 'Join',
      full: false,
    });
  });

  it('says a started table is playing', () => {
    expect(lobbyRow({ ...base, status: 'playing', players: 4 })).toMatchObject({ status: 'Playing', detail: '4 of 6 seats · $1/$2 · $200 buy-in' });
  });

  it('falls back when nobody has sat down, and marks full tables', () => {
    expect(lobbyRow({ ...base, host: null, players: 0 }).title).toBe('Open table');
    expect(lobbyRow({ ...base, players: 6 })).toMatchObject({ action: 'Full', full: true });
  });
});
