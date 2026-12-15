import { describe, expect, it } from 'vitest';
import { act, createTable, forceAction, seatPlayer, startHand, viewFor, type TableState } from '../engine/table';
import { describeLog } from './log';

const CONFIG = { smallBlind: 1, bigBlind: 2, buyIn: 200, maxSeats: 6, actionMs: 30_000 };
const NOW = 1_000_000;
const ok = (r: { ok: true; state: TableState } | { ok: false; error: string }) => {
  if (!r.ok) throw new Error(r.error);
  return r.state;
};

describe('the hand log in words', () => {
  it('names each player, calls you "You", and marks Streets', () => {
    let s = ['ann', 'bob', 'cat'].reduce((t, n) => ok(seatPlayer(t, { playerId: n, nickname: n })), createTable(CONFIG));
    s = ok(startHand(s, { now: NOW }));
    s = ok(act(s, 'ann', { type: 'raise', to: 6 }, NOW));
    s = ok(act(s, 'bob', { type: 'call' }, NOW));
    s = ok(act(s, 'cat', { type: 'call' }, NOW));
    s = ok(act(s, 'bob', { type: 'check' }, NOW));
    s.hand!.deadline = NOW;
    s = ok(forceAction(s, NOW));
    expect(describeLog(viewFor(s, 'bob'))).toEqual([
      { kind: 'street', text: 'Preflop' },
      { kind: 'action', text: 'You posted $1' },
      { kind: 'action', text: 'cat posted $2' },
      { kind: 'action', text: 'ann raised to $6' },
      { kind: 'action', text: 'You called $5' },
      { kind: 'action', text: 'cat called $4' },
      { kind: 'street', text: 'Flop' },
      { kind: 'action', text: 'You checked' },
      { kind: 'action', text: 'cat checked (out of time)' },
    ]);
  });
});
