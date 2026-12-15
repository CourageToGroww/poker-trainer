import { describe, expect, it } from 'vitest';
import { act, createTable, forceAction, seatPlayer, startHand, viewFor, type TableState } from '../engine/table';
import { createDeck } from '../engine/deck';
import { buildReview, coachMoves } from './review';

const CONFIG = { smallBlind: 1, bigBlind: 2, buyIn: 200, maxSeats: 6, actionMs: 30_000 };
const NOW = 1_000_000;
const ok = (r: { ok: true; state: TableState } | { ok: false; error: string }) => {
  if (!r.ok) throw new Error(r.error);
  return r.state;
};

describe('reading the coach', () => {
  it.each([
    ['FOLD - UTG needs top 15% hands', ['fold']],
    ['CALL or 3-BET - Strong hand, play aggressively', ['call', 'raise']],
    ['RAISE to steal or CALL if raised', ['raise', 'call']],
    ['CHECK your option - Free card!', ['check']],
    ['Complete or RAISE to isolate BB', ['raise']],
    ['Play carefully', []],
  ])('%s', (text, moves) => {
    expect(coachMoves(text)).toEqual(moves);
  });
});

describe('the hand review', () => {
  it('lists only your own decisions, with what the coach would have done', () => {
    let s = ['ann', 'bob', 'cat'].reduce((t, n) => ok(seatPlayer(t, { playerId: n, nickname: n })), createTable(CONFIG));
    s = ok(startHand(s, { now: NOW, deck: createDeck(() => 0) }));
    s = ok(act(s, 'ann', { type: 'call' }, NOW));
    s = ok(act(s, 'bob', { type: 'fold' }, NOW));
    s = ok(act(s, 'cat', { type: 'check' }, NOW));
    const view = viewFor(s, 'ann');
    const review = buildReview(view);
    expect(review).toHaveLength(1);
    expect(review[0]).toMatchObject({ street: 'preflop', action: 'call', amount: 2, toCall: 2, pot: 3, auto: false });
    expect(typeof review[0].coach).toBe('string');
    expect(['agree', 'differ', 'unclear']).toContain(review[0].verdict);
  });

  it('includes moves the table made for you, marked as such', () => {
    let s = ['ann', 'bob'].reduce((t, n) => ok(seatPlayer(t, { playerId: n, nickname: n })), createTable(CONFIG));
    s = ok(startHand(s, { now: NOW }));
    s.hand!.deadline = NOW;
    s = ok(forceAction(s, NOW));
    expect(buildReview(viewFor(s, 'ann'))[0]).toMatchObject({ action: 'fold', auto: true });
  });

  it('is empty when you were not dealt in', () => {
    let s = ['ann', 'bob'].reduce((t, n) => ok(seatPlayer(t, { playerId: n, nickname: n })), createTable(CONFIG));
    s = ok(startHand(s, { now: NOW }));
    s = ok(seatPlayer(s, { playerId: 'cat', nickname: 'cat' }));
    expect(buildReview(viewFor(s, 'cat'))).toEqual([]);
  });
});
