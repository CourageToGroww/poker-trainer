import { describe, expect, it } from 'vitest';
import { act, createTable, seatPlayer, startHand, startTable, viewFor, type TableState } from '../engine/table';
import { createDeck } from '../engine/deck';
import { seatsForView, slotFor } from './adapt';

const CONFIG = { smallBlind: 1, bigBlind: 2, buyIn: 200, maxSeats: 6, actionMs: 30_000 };
const NOW = 1_000_000;

const ok = (r: { ok: true; state: TableState } | { ok: false; error: string }) => {
  if (!r.ok) throw new Error(r.error);
  return r.state;
};

const table = (...names: string[]) =>
  names.reduce((s, n) => ok(seatPlayer(s, { playerId: n, nickname: n })), createTable(CONFIG));

describe('placing seats around the table', () => {
  it('always puts you at the bottom and spreads the others evenly', () => {
    expect(slotFor(2, 2, 6)).toBe(0);
    expect(slotFor(3, 2, 6)).toBe(1);
    expect(slotFor(5, 2, 6)).toBe(4);
    expect(slotFor(1, 2, 6)).toBe(7);
    expect(slotFor(1, 0, 2)).toBe(4);
  });
});

describe('turning the server view into seats', () => {
  it('shows your cards face up and others face down, with names', () => {
    const s = ok(startHand(table('ann', 'bob', 'cat'), { now: NOW, deck: createDeck(() => 0) }));
    const { players } = seatsForView(viewFor(s, 'bob'), NOW);
    const me = players.find((p) => p.position === 0)!;
    expect(me.name).toBe('bob');
    expect(me.cards.every((c) => !c.hidden)).toBe(true);
    const ann = players.find((p) => p.name === 'ann')!;
    expect(ann.cards).toHaveLength(2);
    expect(ann.cards.every((c) => c.hidden)).toBe(true);
  });

  it('marks the dealer, whose turn it is, and the clock already used', () => {
    const s = ok(startHand(table('ann', 'bob', 'cat'), { now: NOW, deck: createDeck(() => 0) }));
    const { players, clock } = seatsForView(viewFor(s, 'bob'), NOW + 12_000);
    expect(players.find((p) => p.name === 'ann')!.isDealer).toBe(true);
    expect(players.find((p) => p.name === 'ann')!.isActive).toBe(true);
    expect(clock).toEqual({ slot: slotFor(0, 1, 6), totalMs: 30_000, elapsedMs: 12_000 });
  });

  it('notes players who are away, sitting out, or waiting for the next hand', () => {
    let s = table('ann', 'bob');
    s.seats[1]!.connected = false;
    s = ok(startHand(s, { now: NOW }));
    s = ok(seatPlayer(s, { playerId: 'cat', nickname: 'cat' }));
    const { players } = seatsForView(viewFor(s, 'ann'), NOW);
    expect(players.find((p) => p.name === 'bob')!.note).toBe('Away');
    expect(players.find((p) => p.name === 'cat')!.note).toBe('Next hand');
  });

  it('shows cards turned up at showdown and who won', () => {
    let s = ok(startHand(table('ann', 'bob'), { now: NOW }));
    s = ok(act(s, 'ann', { type: 'raise', to: 200 }, NOW));
    s = ok(act(s, 'bob', { type: 'call' }, NOW));
    const { players, winners } = seatsForView(viewFor(s, 'ann'), NOW);
    const bob = players.find((p) => p.name === 'bob')!;
    expect(bob.cards.some((c) => c.hidden)).toBe(false);
    expect(winners.length).toBeGreaterThan(0);
    expect(winners[0]).toHaveProperty('amount');
  });
});

describe('a Waiting table', () => {
  it('labels the Host seat until the Host presses Start', () => {
    const waiting = table('ann', 'bob');
    const before = seatsForView(viewFor(waiting, 'bob'), NOW).players;
    expect(before.find((p) => p.name === 'ann')!.note).toBe('Host');
    expect(before.find((p) => p.name === 'bob')!.note).toBeUndefined();
    const started = ok(startTable(waiting, 'ann'));
    expect(seatsForView(viewFor(started, 'bob'), NOW).players.find((p) => p.name === 'ann')!.note).toBeUndefined();
  });
});
