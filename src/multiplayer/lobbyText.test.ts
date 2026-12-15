import { describe, expect, it } from 'vitest';
import { lobbyRow, visibleTables } from './lobbyText';

const base = { id: 'x', blinds: '1/2' as const, seats: 6, players: 2, host: 'Ann', status: 'waiting' as const, seated: [] };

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

const t = (id: string, blinds: '1/2' | '5/10' | '25/50', players: number, seats = 6) => ({
  ...base,
  id,
  blinds,
  players,
  seats,
  status: (players >= 2 ? 'playing' : 'waiting') as 'playing' | 'waiting',
});

describe('choosing which tables to show', () => {
  const all = [t('a', '1/2', 3), t('b', '5/10', 1), t('c', '1/2', 6), t('d', '25/50', 0), t('e', '1/2', 1)];

  it('lists Waiting tables first, then the busiest', () => {
    expect(visibleTables(all, { stakes: 'all', hideFull: false, sort: 'default' }).map((x) => x.id)).toEqual([
      'b',
      'e',
      'd',
      'c',
      'a',
    ]);
  });

  it('filters by stakes and hides full tables', () => {
    expect(visibleTables(all, { stakes: '1/2', hideFull: true, sort: 'default' }).map((x) => x.id)).toEqual(['e', 'a']);
  });

  it('sorts by stakes or by players when a column is chosen', () => {
    expect(visibleTables(all, { stakes: 'all', hideFull: false, sort: 'stakes-desc' }).map((x) => x.id)[0]).toBe('d');
    expect(visibleTables(all, { stakes: 'all', hideFull: false, sort: 'players-desc' }).map((x) => x.id)).toEqual([
      'c',
      'a',
      'b',
      'e',
      'd',
    ]);
    expect(visibleTables(all, { stakes: 'all', hideFull: false, sort: 'players-asc' }).map((x) => x.id)[0]).toBe('d');
  });
});
