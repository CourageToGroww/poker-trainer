import { describe, expect, it } from 'vitest';
import type { Card } from './types';
import { createDeck } from './deck';
import { cards } from './testCards';
import {
  act,
  claimHost,
  createTable,
  removeByHost,
  startTable,
  forceAction,
  legalActions,
  positionNames,
  rebuy,
  removePlayer,
  seatPlayer,
  setSittingOut,
  startHand,
  viewFor,
  type TableConfig,
  type TableState,
} from './table';

const CONFIG: TableConfig = { smallBlind: 1, bigBlind: 2, buyIn: 200, maxSeats: 6, actionMs: 30_000 };
const NOW = 1_000_000;

/** A deterministic RNG so random-play tests are repeatable. */
const seeded = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
const seededInt = (seed: number) => {
  const r = seeded(seed);
  return (n: number) => Math.floor(r() * n);
};

/** The given cards first, then the rest of a fresh deck in a fixed order. */
const deckFrom = (top: string): Card[] => {
  const head = top.trim() ? cards(top) : [];
  const key = (c: Card) => `${c.rank}${c.suit}`;
  const used = new Set(head.map(key));
  const rest = createDeck(() => 0).filter((c) => !used.has(key(c)));
  return [...head, ...rest];
};

const ok = (r: ReturnType<typeof act>): TableState => {
  if (!r.ok) throw new Error(`expected ok, got ${r.error}`);
  return r.state;
};

const seat = (state: TableState, ...names: string[]) =>
  names.reduce((s, name) => ok(seatPlayer(s, { playerId: name, nickname: name })), state);

const totalChips = (s: TableState) =>
  s.seats.reduce((n, seatState) => n + (seatState?.chips ?? 0), 0) +
  (s.hand && !s.hand.result ? s.hand.players.reduce((n, p) => n + p.contributed, 0) : 0);

describe('seating', () => {
  it('seats players in the first free seat with the buy-in', () => {
    const s = seat(createTable(CONFIG), 'ann', 'bob');
    expect(s.seats[0]).toMatchObject({ playerId: 'ann', chips: 200, status: 'active' });
    expect(s.seats[1]).toMatchObject({ playerId: 'bob', chips: 200 });
  });

  it('rejects a nickname already used at the table, ignoring case', () => {
    const s = seat(createTable(CONFIG), 'ann');
    const r = seatPlayer(s, { playerId: 'p2', nickname: 'ANN' });
    expect(r).toEqual({ ok: false, error: 'nickname-taken' });
  });

  it('rejects a player who is already seated', () => {
    const s = seat(createTable(CONFIG), 'ann');
    expect(seatPlayer(s, { playerId: 'ann', nickname: 'other' })).toEqual({ ok: false, error: 'already-seated' });
  });

  it('rejects a full table', () => {
    const s = seat(createTable({ ...CONFIG, maxSeats: 2 }), 'ann', 'bob');
    expect(seatPlayer(s, { playerId: 'cat', nickname: 'cat' })).toEqual({ ok: false, error: 'table-full' });
  });
});

describe('hosting', () => {
  it('makes the first seated player the Host of a Waiting Table', () => {
    const s = seat(createTable(CONFIG), 'ann', 'bob');
    expect(s.host).toBe('ann');
    expect(s.started).toBe(false);
    expect(viewFor(s, 'bob')).toMatchObject({ host: 0, started: false });
  });

  it('lets only the Host start, once, with two players who can play', () => {
    const one = seat(createTable(CONFIG), 'ann');
    expect(startTable(one, 'ann')).toEqual({ ok: false, error: 'not-enough-players' });
    const two = seat(one, 'bob');
    expect(startTable(two, 'bob')).toEqual({ ok: false, error: 'not-host' });
    const started = ok(startTable(two, 'ann'));
    expect(started.started).toBe(true);
    expect(startTable(started, 'ann')).toEqual({ ok: false, error: 'already-started' });
  });

  it('lets the Host remove another player only while Waiting', () => {
    const s = seat(createTable(CONFIG), 'ann', 'bob', 'cat');
    expect(removeByHost(s, 'bob', 2, NOW)).toEqual({ ok: false, error: 'not-host' });
    expect(removeByHost(s, 'ann', 0, NOW)).toEqual({ ok: false, error: 'no-player' });
    expect(removeByHost(s, 'ann', 5, NOW)).toEqual({ ok: false, error: 'no-player' });
    const removed = ok(removeByHost(s, 'ann', 1, NOW));
    expect(removed.seats[1]).toBeNull();
    const started = ok(startTable(s, 'ann'));
    expect(removeByHost(started, 'ann', 1, NOW)).toEqual({ ok: false, error: 'already-started' });
  });

  it('passes the Host role to the longest-seated player when the Host leaves', () => {
    let s = seat(createTable(CONFIG), 'ann', 'bob', 'cat');
    s = ok(removePlayer(s, 'bob', NOW));
    s = seat(s, 'dan'); // takes seat 1, but joined after cat
    s = ok(removePlayer(s, 'ann', NOW));
    expect(s.host).toBe('cat');
    s = ok(removePlayer(s, 'cat', NOW));
    s = ok(removePlayer(s, 'dan', NOW));
    expect(s.host).toBeNull();
    expect(seat(s, 'eve').host).toBe('eve');
  });

  it('hands the Host role to a seated player who claims it', () => {
    const s = ok(claimHost(seat(createTable(CONFIG), 'ann', 'bob'), 'bob'));
    expect(s.host).toBe('bob');
    expect(claimHost(s, 'zed')).toEqual({ ok: false, error: 'not-seated' });
  });
});

describe('starting a hand', () => {
  it('needs two players who can play', () => {
    const s = seat(createTable(CONFIG), 'ann');
    expect(startHand(s, { now: NOW })).toEqual({ ok: false, error: 'not-enough-players' });
  });

  it('moves the button, posts blinds and gives the first action left of the big blind', () => {
    const s = ok(startHand(seat(createTable(CONFIG), 'ann', 'bob', 'cat', 'dan'), { now: NOW, deck: deckFrom('') }));
    const h = s.hand!;
    expect(h.button).toBe(0);
    expect(s.seats[1]!.chips).toBe(199);
    expect(s.seats[2]!.chips).toBe(198);
    expect(h.currentBet).toBe(2);
    expect(h.toAct).toBe(3);
    expect(h.deadline).toBe(NOW + 30_000);
    expect(h.players.every((p) => p.holeCards.length === 2)).toBe(true);
  });

  it('heads-up: the button posts the small blind and acts first preflop, last after', () => {
    let s = ok(startHand(seat(createTable(CONFIG), 'ann', 'bob'), { now: NOW, deck: deckFrom('') }));
    expect(s.hand!.button).toBe(0);
    expect(s.seats[0]!.chips).toBe(199);
    expect(s.hand!.toAct).toBe(0);
    s = ok(act(s, 'ann', { type: 'call' }, NOW));
    s = ok(act(s, 'bob', { type: 'check' }, NOW));
    expect(s.hand!.street).toBe('flop');
    expect(s.hand!.toAct).toBe(1);
  });

  it('moves the button to the next player on the next hand', () => {
    let s = ok(startHand(seat(createTable(CONFIG), 'ann', 'bob', 'cat'), { now: NOW }));
    s = ok(act(s, 'ann', { type: 'fold' }, NOW));
    s = ok(act(s, 'bob', { type: 'fold' }, NOW));
    expect(s.hand!.result).not.toBeNull();
    s = ok(startHand(s, { now: NOW }));
    expect(s.hand!.button).toBe(1);
  });

  it('does not deal in a player who sat down during a hand', () => {
    let s = ok(startHand(seat(createTable(CONFIG), 'ann', 'bob'), { now: NOW }));
    s = seat(s, 'cat');
    expect(s.hand!.players.map((p) => p.playerId).sort()).toEqual(['ann', 'bob']);
    s = ok(act(s, 'ann', { type: 'fold' }, NOW));
    s = ok(startHand(s, { now: NOW }));
    expect(s.hand!.players.map((p) => p.playerId).sort()).toEqual(['ann', 'bob', 'cat']);
  });
});

describe('betting rules', () => {
  const fourHanded = () =>
    ok(startHand(seat(createTable(CONFIG), 'ann', 'bob', 'cat', 'dan'), { now: NOW, deck: deckFrom('') }));

  it('rejects acting out of turn', () => {
    expect(act(fourHanded(), 'ann', { type: 'fold' }, NOW)).toEqual({ ok: false, error: 'not-your-turn' });
  });

  it('rejects a check when facing a bet', () => {
    expect(act(fourHanded(), 'dan', { type: 'check' }, NOW)).toEqual({ ok: false, error: 'cannot-check' });
  });

  it('rejects a raise smaller than the last raise', () => {
    let s = ok(act(fourHanded(), 'dan', { type: 'raise', to: 6 }, NOW));
    expect(legalActions(s, 'ann')).toMatchObject({ minRaiseTo: 10 });
    expect(act(s, 'ann', { type: 'raise', to: 9 }, NOW)).toEqual({ ok: false, error: 'raise-too-small' });
    s = ok(act(s, 'ann', { type: 'raise', to: 10 }, NOW));
    expect(s.hand!.currentBet).toBe(10);
  });

  it('rejects a raise larger than the stack', () => {
    expect(act(fourHanded(), 'dan', { type: 'raise', to: 201 }, NOW)).toEqual({ ok: false, error: 'not-enough-chips' });
  });

  it('a short all-in raise does not reopen raising for players who already acted', () => {
    let s = seat(createTable(CONFIG), 'ann', 'bob', 'cat');
    s.seats[0]!.chips = 25;
    s = ok(startHand(s, { now: NOW, deck: deckFrom('') }));
    // Button ann acts first three-handed.
    s = ok(act(s, 'ann', { type: 'call' }, NOW));
    s = ok(act(s, 'bob', { type: 'raise', to: 20 }, NOW));
    s = ok(act(s, 'cat', { type: 'call' }, NOW));
    s = ok(act(s, 'ann', { type: 'raise', to: 25 }, NOW));
    expect(s.hand!.toAct).toBe(1);
    expect(legalActions(s, 'bob')).toMatchObject({ canRaise: false, callAmount: 5 });
    expect(act(s, 'bob', { type: 'raise', to: 60 }, NOW)).toEqual({ ok: false, error: 'raise-not-allowed' });
    s = ok(act(s, 'bob', { type: 'call' }, NOW));
    s = ok(act(s, 'cat', { type: 'call' }, NOW));
    expect(s.hand!.street).toBe('flop');
  });

  it('a successful action resets the timeout count', () => {
    let s = fourHanded();
    s.seats[3]!.timeouts = 1;
    s = ok(act(s, 'dan', { type: 'call' }, NOW));
    expect(s.seats[3]!.timeouts).toBe(0);
  });
});

describe('ending a hand', () => {
  it('gives the pot to the last player when everyone else folds, showing no cards', () => {
    let s = ok(startHand(seat(createTable(CONFIG), 'ann', 'bob', 'cat'), { now: NOW }));
    s = ok(act(s, 'ann', { type: 'fold' }, NOW));
    s = ok(act(s, 'bob', { type: 'fold' }, NOW));
    expect(s.hand!.result).toMatchObject({ payouts: { cat: 3 }, shown: {} });
    expect(s.seats[2]!.chips).toBe(201);
    expect(s.hand!.toAct).toBeNull();
  });

  it('runs out the board when everyone is all in and pays the best hand', () => {
    // Deal order is from the seat left of the button: bob, cat, then ann (button).
    const deck = deckFrom('Kh Kd  2c 7d  Ah Ad  Ks 9c 4h 3s Jd');
    let s = ok(startHand(seat(createTable(CONFIG), 'ann', 'bob', 'cat'), { now: NOW, deck }));
    s = ok(act(s, 'ann', { type: 'raise', to: 200 }, NOW));
    s = ok(act(s, 'bob', { type: 'call' }, NOW));
    s = ok(act(s, 'cat', { type: 'fold' }, NOW));
    const h = s.hand!;
    expect(h.board).toHaveLength(5);
    // bob makes three kings and beats ann's aces.
    expect(h.result!.payouts).toEqual({ bob: 402 });
    expect(Object.keys(h.result!.shown).sort()).toEqual(['ann', 'bob']);
    expect(s.seats[0]!.chips).toBe(0);
    expect(s.seats[1]!.chips).toBe(402);
  });

  it('builds a side pot for a short all-in', () => {
    const deck = deckFrom('Ah Ad  Kh Kd  Qh Qd  2c 7s 9d 3h 4s');
    let s = seat(createTable(CONFIG), 'ann', 'bob', 'cat');
    s.seats[1]!.chips = 50;
    s = ok(startHand(s, { now: NOW, deck }));
    // Button ann; bob (short) gets aces, cat kings, ann queens.
    s = ok(act(s, 'ann', { type: 'raise', to: 200 }, NOW));
    s = ok(act(s, 'bob', { type: 'call' }, NOW));
    s = ok(act(s, 'cat', { type: 'call' }, NOW));
    expect(s.hand!.result!.payouts).toEqual({ bob: 150, cat: 300 });
    expect(s.seats.slice(0, 3).map((x) => x!.chips)).toEqual([0, 150, 300]);
  });
});

describe('the action clock', () => {
  it('does nothing before the deadline', () => {
    const s = ok(startHand(seat(createTable(CONFIG), 'ann', 'bob', 'cat'), { now: NOW }));
    expect(forceAction(s, NOW + 29_999)).toEqual({ ok: false, error: 'not-due' });
  });

  it('folds a player facing a bet when time runs out', () => {
    let s = ok(startHand(seat(createTable(CONFIG), 'ann', 'bob', 'cat'), { now: NOW }));
    s = ok(forceAction(s, NOW + 30_000));
    expect(s.hand!.players.find((p) => p.playerId === 'ann')!.folded).toBe(true);
    expect(s.hand!.log[s.hand!.log.length - 1]).toMatchObject({ playerId: 'ann', type: 'fold', auto: true });
    expect(s.seats[0]!.timeouts).toBe(1);
  });

  it('checks for a player when checking is free', () => {
    let s = ok(startHand(seat(createTable(CONFIG), 'ann', 'bob', 'cat'), { now: NOW }));
    s = ok(act(s, 'ann', { type: 'call' }, NOW));
    s = ok(act(s, 'bob', { type: 'call' }, NOW));
    s = ok(forceAction(s, NOW + 30_000));
    expect(s.hand!.log[s.hand!.log.length - 1]).toMatchObject({ playerId: 'cat', type: 'check', auto: true });
    expect(s.hand!.street).toBe('flop');
  });

  it('sits a player out after two timeouts in a row', () => {
    let s = ok(startHand(seat(createTable(CONFIG), 'ann', 'bob', 'cat'), { now: NOW }));
    s.seats[0]!.timeouts = 1;
    s = ok(forceAction(s, NOW + 30_000));
    expect(s.seats[0]!.status).toBe('sitting-out');
  });

  it('sits a disconnected player out at once', () => {
    let s = ok(startHand(seat(createTable(CONFIG), 'ann', 'bob', 'cat'), { now: NOW }));
    s = ok(forceAction(s, NOW, { sitOut: true }));
    expect(s.seats[0]!.status).toBe('sitting-out');
    expect(s.hand!.players.find((p) => p.playerId === 'ann')!.folded).toBe(true);
  });

  it('does not deal in a player who is sitting out', () => {
    let s = seat(createTable(CONFIG), 'ann', 'bob', 'cat');
    s = ok(setSittingOut(s, 'cat', true));
    s = ok(startHand(s, { now: NOW }));
    expect(s.hand!.players.map((p) => p.playerId).sort()).toEqual(['ann', 'bob']);
  });
});

describe('leaving and rebuying', () => {
  it('folds a player who leaves mid-hand and moves the action on', () => {
    let s = ok(startHand(seat(createTable(CONFIG), 'ann', 'bob', 'cat'), { now: NOW }));
    s = ok(removePlayer(s, 'ann', NOW));
    expect(s.seats[0]).toBeNull();
    expect(s.hand!.toAct).toBe(1);
  });

  it('ends the hand when a leaver leaves one player', () => {
    let s = ok(startHand(seat(createTable(CONFIG), 'ann', 'bob'), { now: NOW }));
    s = ok(removePlayer(s, 'bob', NOW));
    expect(s.hand!.result!.payouts).toEqual({ ann: 3 });
    expect(s.seats[0]!.chips).toBe(202);
  });

  it('lets a broke player rebuy between hands only', () => {
    let s = seat(createTable(CONFIG), 'ann', 'bob');
    expect(rebuy(s, 'ann')).toEqual({ ok: false, error: 'has-chips' });
    s.seats[0]!.chips = 0;
    s = ok(rebuy(s, 'ann'));
    expect(s.seats[0]!.chips).toBe(200);
  });
});

describe('what each player can see', () => {
  it('shows your own cards and hides everyone else’s and the deck', () => {
    const s = ok(startHand(seat(createTable(CONFIG), 'ann', 'bob', 'cat'), { now: NOW }));
    const v = viewFor(s, 'ann');
    const text = JSON.stringify(v);
    const mine = s.hand!.players.find((p) => p.playerId === 'ann')!.holeCards;
    expect(v.you!.holeCards).toEqual(mine);
    for (const p of s.hand!.players.filter((x) => x.playerId !== 'ann')) {
      for (const c of p.holeCards) expect(text).not.toContain(`"rank":"${c.rank}","suit":"${c.suit}"`);
    }
    expect(text).not.toContain('deck');
    expect(text).not.toContain('playerId');
  });

  it('shows cards revealed at showdown', () => {
    const deck = deckFrom('Kh Kd  2c 7d  Ah Ad  Ks 9c 4h 3s Jd');
    let s = ok(startHand(seat(createTable(CONFIG), 'ann', 'bob', 'cat'), { now: NOW, deck }));
    s = ok(act(s, 'ann', { type: 'raise', to: 200 }, NOW));
    s = ok(act(s, 'bob', { type: 'call' }, NOW));
    s = ok(act(s, 'cat', { type: 'fold' }, NOW));
    const v = viewFor(s, 'cat');
    expect(v.seats[0]!.shownCards).toEqual(cards('Ah Ad'));
    expect(v.seats[2]!.shownCards).toBeNull();
  });
});

describe('position names', () => {
  it('names seats from the button', () => {
    expect(positionNames(2)).toEqual(['BTN', 'BB']);
    expect(positionNames(3)).toEqual(['BTN', 'SB', 'BB']);
    expect(positionNames(6)).toEqual(['BTN', 'SB', 'BB', 'MP', 'HJ', 'CO']);
    expect(positionNames(8)).toEqual(['BTN', 'SB', 'BB', 'UTG', 'UTG+1', 'MP', 'HJ', 'CO']);
  });
});

describe('random play', () => {
  it('never creates or loses chips and always finishes hands', () => {
    const pick = seededInt(7);
    let s = seat(createTable({ ...CONFIG, maxSeats: 6 }), 'a', 'b', 'c', 'd', 'e', 'f');
    const start = totalChips(s);
    for (let hand = 0; hand < 300; hand++) {
      for (const x of s.seats) if (x && x.chips === 0) s = ok(rebuy(s, x.playerId));
      const total = totalChips(s);
      s = ok(startHand(s, { now: NOW, randomInt: pick }));
      let guard = 0;
      while (!s.hand!.result) {
        if (guard++ > 200) throw new Error('hand did not finish');
        const who = s.hand!.players.find((p) => p.seat === s.hand!.toAct)!.playerId;
        const l = legalActions(s, who)!;
        const roll = pick(10);
        const choice =
          roll < 2 ? { type: 'fold' as const }
          : roll < 6 ? (l.canCheck ? { type: 'check' as const } : { type: 'call' as const })
          : l.canRaise ? { type: 'raise' as const, to: l.minRaiseTo + pick(Math.max(1, l.maxRaiseTo - l.minRaiseTo + 1)) }
          : { type: 'call' as const };
        const r = act(s, who, choice, NOW);
        s = r.ok ? r.state : ok(act(s, who, { type: l.canCheck ? 'check' : 'fold' }, NOW));
      }
      expect(totalChips(s)).toBe(total);
    }
    expect(start).toBeGreaterThan(0);
  });
});
