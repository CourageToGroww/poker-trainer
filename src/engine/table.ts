/**
 * Server-authoritative Multiplayer Table: seating, dealing, betting and showdown.
 *
 * Every function is pure: it takes a TableState and returns a new one (or an error),
 * never touching the network, timers or storage. The Durable Object that hosts a
 * Table owns time (it passes `now`) and randomness (it passes nothing, so the deck
 * comes from the Web Crypto shuffle).
 */
import type { Card, Position, Street } from './types';
import { createDeck, type RandomInt } from './deck';
import { evaluateHand, type HandCategory } from './handEvaluator';
import { awardPots } from './pots';

export interface TableConfig {
  smallBlind: number;
  bigBlind: number;
  buyIn: number;
  /** 2 to 8. */
  maxSeats: number;
  /** Action Clock length in milliseconds. */
  actionMs: number;
}

export type SeatStatus = 'active' | 'sitting-out';

export interface SeatState {
  playerId: string;
  nickname: string;
  chips: number;
  status: SeatStatus;
  connected: boolean;
  /** Action Clock timeouts in a row. Reset by any action the player takes. */
  timeouts: number;
}

export interface HandPlayer {
  playerId: string;
  seat: number;
  holeCards: Card[];
  /** Chips put in on the current Street. */
  bet: number;
  /** Chips put in during the whole Hand, current Street included. */
  contributed: number;
  folded: boolean;
  allIn: boolean;
  /** Has acted since the last full raise (or the start of the Street). */
  acted: boolean;
}

export type LoggedAction = 'post' | 'fold' | 'check' | 'call' | 'raise';

export interface HandLogEntry {
  playerId: string;
  seat: number;
  street: Exclude<Street, 'showdown'>;
  type: LoggedAction;
  /** Chips this action added. */
  added: number;
  /** The player's bet on this Street after the action. */
  betTo: number;
  /** What the player had to call before acting. */
  toCall: number;
  /** Total chips in the pot before the action. */
  potBefore: number;
  /** Taken by the Table for the player (Action Clock or disconnect). */
  auto: boolean;
}

export interface HandResult {
  /** Chips won per player id. */
  payouts: Record<string, number>;
  /** Hole cards turned face up at Showdown, per player id. Empty when uncontested. */
  shown: Record<string, Card[]>;
  /** Best hand category per player shown. */
  categories: Record<string, HandCategory>;
}

export interface HandState {
  number: number;
  button: number;
  street: Street;
  deck: Card[];
  board: Card[];
  /** Dealt-in players in seat order starting left of the button. */
  players: HandPlayer[];
  /** Seat whose turn it is, or null when nobody can act. */
  toAct: number | null;
  currentBet: number;
  /** Size of the last full raise on this Street; the next raise must be at least this much. */
  minRaise: number;
  /** When the Action Clock runs out for `toAct`. */
  deadline: number | null;
  log: HandLogEntry[];
  result: HandResult | null;
}

export interface TableState {
  config: TableConfig;
  seats: (SeatState | null)[];
  /** Seat of the last button, -1 before the first Hand. */
  button: number;
  handCount: number;
  hand: HandState | null;
  /** The Host's playerId: the only player who can Start the Table. Null when nobody is seated. */
  host: string | null;
  /** False while Waiting: the Host has not pressed Start, so no Hands are dealt. */
  started: boolean;
  /** Seated playerIds, longest-seated first; the Host role passes down this list. */
  joinOrder: string[];
}

export type TableError =
  | 'table-full'
  | 'nickname-taken'
  | 'already-seated'
  | 'not-seated'
  | 'not-enough-players'
  | 'hand-in-progress'
  | 'no-hand'
  | 'not-your-turn'
  | 'cannot-check'
  | 'nothing-to-call'
  | 'raise-not-allowed'
  | 'raise-too-small'
  | 'not-enough-chips'
  | 'not-due'
  | 'has-chips'
  | 'no-chips'
  | 'not-host'
  | 'already-started'
  | 'no-player';

export type Result = { ok: true; state: TableState } | { ok: false; error: TableError };

export type PlayerAction =
  | { type: 'fold' }
  | { type: 'check' }
  | { type: 'call' }
  /** Raise (or bet) to this total for the Street. Raising to your whole stack is going all in. */
  | { type: 'raise'; to: number };

const fail = (error: TableError): Result => ({ ok: false, error });
const done = (state: TableState): Result => ({ ok: true, state });
const clone = (s: TableState): TableState => structuredClone(s);

export const isHandLive = (s: TableState): boolean => !!s.hand && !s.hand.result;

// ---------------------------------------------------------------------------
// Seating
// ---------------------------------------------------------------------------

export const createTable = (config: TableConfig): TableState => ({
  config,
  seats: Array.from({ length: config.maxSeats }, () => null),
  button: -1,
  handCount: 0,
  hand: null,
  host: null,
  started: false,
  joinOrder: [],
});

const seatOf = (s: TableState, playerId: string) => s.seats.findIndex((x) => x?.playerId === playerId);

export const seatPlayer = (state: TableState, player: { playerId: string; nickname: string }): Result => {
  if (seatOf(state, player.playerId) !== -1) return fail('already-seated');
  const taken = state.seats.some((x) => x && x.nickname.toLowerCase() === player.nickname.toLowerCase());
  if (taken) return fail('nickname-taken');
  const free = state.seats.indexOf(null);
  if (free === -1) return fail('table-full');
  const s = clone(state);
  s.seats[free] = {
    playerId: player.playerId,
    nickname: player.nickname,
    chips: s.config.buyIn,
    status: 'active',
    connected: true,
    timeouts: 0,
  };
  s.joinOrder = [...(s.joinOrder ?? []), player.playerId];
  s.host ??= player.playerId;
  return done(s);
};

/** Makes a seated player the Host (the creator, arriving after someone else sat down). */
export const claimHost = (state: TableState, playerId: string): Result => {
  if (seatOf(state, playerId) === -1) return fail('not-seated');
  const s = clone(state);
  s.host = playerId;
  return done(s);
};

const canPlayCount = (s: TableState) => s.seats.filter((x) => x && x.status === 'active' && x.chips > 0).length;

/** The Host presses Start: Hands are dealt from now on. */
export const startTable = (state: TableState, playerId: string): Result => {
  if (state.host !== playerId) return fail('not-host');
  if (state.started) return fail('already-started');
  if (canPlayCount(state) < 2) return fail('not-enough-players');
  const s = clone(state);
  s.started = true;
  return done(s);
};

/** The Host removes the player in `seat`. Only while Waiting, and never themselves. */
export const removeByHost = (state: TableState, hostId: string, seat: number, now: number): Result => {
  if (state.host !== hostId) return fail('not-host');
  if (state.started) return fail('already-started');
  const target = Number.isInteger(seat) ? state.seats[seat] : null;
  if (!target || target.playerId === hostId) return fail('no-player');
  return removePlayer(state, target.playerId, now);
};

export const setConnected = (state: TableState, playerId: string, connected: boolean): Result => {
  const i = seatOf(state, playerId);
  if (i === -1) return fail('not-seated');
  const s = clone(state);
  s.seats[i]!.connected = connected;
  return done(s);
};

export const setSittingOut = (state: TableState, playerId: string, out: boolean): Result => {
  const i = seatOf(state, playerId);
  if (i === -1) return fail('not-seated');
  if (!out && state.seats[i]!.chips === 0) return fail('no-chips');
  const s = clone(state);
  s.seats[i]!.status = out ? 'sitting-out' : 'active';
  if (!out) s.seats[i]!.timeouts = 0;
  return done(s);
};

export const rebuy = (state: TableState, playerId: string): Result => {
  const i = seatOf(state, playerId);
  if (i === -1) return fail('not-seated');
  if (state.seats[i]!.chips > 0) return fail('has-chips');
  if (isHandLive(state) && inHand(state, playerId)) return fail('hand-in-progress');
  const s = clone(state);
  s.seats[i]!.chips = s.config.buyIn;
  return done(s);
};

/** Frees the seat. A player still in a live Hand folds first. */
export const removePlayer = (state: TableState, playerId: string, now: number): Result => {
  const i = seatOf(state, playerId);
  if (i === -1) return fail('not-seated');
  let s = clone(state);
  const p = isHandLive(s) ? s.hand!.players.find((x) => x.playerId === playerId && !x.folded) : undefined;
  if (p) {
    s.seats[i]!.chips = 0; // chips behind leave with the player; what is in the pot stays
    if (s.hand!.toAct === p.seat) {
      s = applyAction(s, p, { type: 'fold' }, now, true);
    } else {
      p.folded = true;
      s = settle(s, now, false);
    }
  }
  s.seats[i] = null;
  s.joinOrder = (s.joinOrder ?? []).filter((id) => id !== playerId);
  if (s.host === playerId) s.host = s.joinOrder.find((id) => seatOf(s, id) !== -1) ?? null;
  return done(s);
};

const inHand = (s: TableState, playerId: string) => !!s.hand?.players.some((p) => p.playerId === playerId);

// ---------------------------------------------------------------------------
// Dealing
// ---------------------------------------------------------------------------

/** Seats from `from + 1` clockwise, once around. */
const clockwise = (count: number, from: number) => Array.from({ length: count }, (_, k) => (from + 1 + k) % count);

export const positionNames = (count: number): Position[] => {
  if (count === 2) return ['BTN', 'BB'];
  const late: Position[] = ['UTG', 'UTG+1', 'MP', 'HJ', 'CO'];
  return ['BTN', 'SB', 'BB', ...late.slice(late.length - (count - 3))];
};

export const startHand = (
  state: TableState,
  opts: { now: number; deck?: Card[]; randomInt?: RandomInt },
): Result => {
  if (isHandLive(state)) return fail('hand-in-progress');
  const n = state.seats.length;
  const eligible = (i: number) => {
    const x = state.seats[i];
    return !!x && x.status === 'active' && x.chips > 0;
  };
  const order = clockwise(n, state.button).filter(eligible);
  if (order.length < 2) return fail('not-enough-players');

  const s = clone(state);
  const button = order[0];
  const seatsFromLeftOfButton = clockwise(n, button).filter(eligible);
  const deck = opts.deck ? [...opts.deck] : createDeck(opts.randomInt);

  s.button = button;
  s.handCount += 1;
  const players: HandPlayer[] = seatsFromLeftOfButton.map((seat) => ({
    playerId: s.seats[seat]!.playerId,
    seat,
    holeCards: deck.splice(0, 2),
    bet: 0,
    contributed: 0,
    folded: false,
    allIn: false,
    acted: false,
  }));
  s.hand = {
    number: s.handCount,
    button,
    street: 'preflop',
    deck,
    board: [],
    players,
    toAct: null,
    currentBet: 0,
    minRaise: s.config.bigBlind,
    deadline: null,
    log: [],
    result: null,
  };

  // Heads-up the button is the small blind.
  const headsUp = players.length === 2;
  const sb = headsUp ? players[1] : players[0];
  const bb = headsUp ? players[0] : players[1];
  post(s, sb, s.config.smallBlind);
  post(s, bb, s.config.bigBlind);
  s.hand.currentBet = s.config.bigBlind;

  return done(advanceFrom(s, bb.seat, opts.now));
};

const potTotal = (h: HandState) => h.players.reduce((n, p) => n + p.contributed, 0);

const putIn = (s: TableState, p: HandPlayer, amount: number) => {
  const seat = s.seats[p.seat];
  // A player who left mid-Hand has no seat; they can no longer put chips in.
  const chips = seat ? seat.chips : 0;
  const added = Math.min(amount, chips);
  if (seat) seat.chips -= added;
  p.bet += added;
  p.contributed += added;
  if (seat && seat.chips === 0) p.allIn = true;
  return added;
};

const post = (s: TableState, p: HandPlayer, blind: number) => {
  const h = s.hand!;
  const potBefore = potTotal(h);
  const added = putIn(s, p, blind);
  h.log.push({ playerId: p.playerId, seat: p.seat, street: 'preflop', type: 'post', added, betTo: p.bet, toCall: 0, potBefore, auto: true });
};

// ---------------------------------------------------------------------------
// Acting
// ---------------------------------------------------------------------------

export interface LegalActions {
  canCheck: boolean;
  /** Chips needed to call (capped at the stack); 0 when checking is free. */
  callAmount: number;
  canRaise: boolean;
  minRaiseTo: number;
  maxRaiseTo: number;
}

const handPlayer = (s: TableState, playerId: string) =>
  s.hand?.players.find((p) => p.playerId === playerId);

export const legalActions = (state: TableState, playerId: string): LegalActions | null => {
  const h = state.hand;
  const p = handPlayer(state, playerId);
  if (!h || h.result || !p || h.toAct !== p.seat) return null;
  const chips = state.seats[p.seat]?.chips ?? 0;
  const toCall = h.currentBet - p.bet;
  const maxRaiseTo = p.bet + chips;
  const othersCanRespond = h.players.some((o) => o !== p && !o.folded && !o.allIn);
  return {
    canCheck: toCall === 0,
    callAmount: Math.min(toCall, chips),
    canRaise: !p.acted && maxRaiseTo > h.currentBet && othersCanRespond,
    minRaiseTo: Math.min(h.currentBet + h.minRaise, maxRaiseTo),
    maxRaiseTo,
  };
};

export const act = (state: TableState, playerId: string, action: PlayerAction, now: number): Result => {
  if (!isHandLive(state)) return fail('no-hand');
  const legal = legalActions(state, playerId);
  if (!legal) return fail('not-your-turn');

  switch (action.type) {
    case 'check':
      if (!legal.canCheck) return fail('cannot-check');
      break;
    case 'call':
      if (legal.canCheck) return fail('nothing-to-call');
      break;
    case 'raise': {
      if (!Number.isSafeInteger(action.to)) return fail('raise-too-small');
      if (action.to > legal.maxRaiseTo) return fail('not-enough-chips');
      if (!legal.canRaise) return fail('raise-not-allowed');
      if (action.to < legal.minRaiseTo) return fail('raise-too-small');
      break;
    }
    case 'fold':
      break;
  }

  const s = clone(state);
  const p = handPlayer(s, playerId)!;
  s.seats[p.seat]!.timeouts = 0;
  return done(applyAction(s, p, action, now, false));
};

/**
 * Acts for the player whose turn it is: check when free, otherwise fold.
 * Due once the Action Clock runs out, or at once with `sitOut` (the player is disconnected).
 */
export const forceAction = (state: TableState, now: number, opts: { sitOut?: boolean } = {}): Result => {
  const h = state.hand;
  if (!h || h.result || h.toAct === null) return fail('no-hand');
  if (!opts.sitOut && (h.deadline === null || now < h.deadline)) return fail('not-due');
  const s = clone(state);
  const p = s.hand!.players.find((x) => x.seat === h.toAct)!;
  const seat = s.seats[p.seat]!;
  seat.timeouts += 1;
  if (opts.sitOut || seat.timeouts >= 2) seat.status = 'sitting-out';
  const type = p.bet === s.hand!.currentBet ? 'check' : 'fold';
  return done(applyAction(s, p, { type }, now, true));
};

/** Applies an already-validated action to a cloned state, then moves the Hand on. */
const applyAction = (s: TableState, p: HandPlayer, action: PlayerAction, now: number, auto: boolean): TableState => {
  const h = s.hand!;
  const toCall = h.currentBet - p.bet;
  const potBefore = potTotal(h);
  let added = 0;
  let type: LoggedAction = action.type;

  if (action.type === 'fold') {
    p.folded = true;
  } else if (action.type === 'call') {
    added = putIn(s, p, toCall);
  } else if (action.type === 'raise') {
    added = putIn(s, p, action.to - p.bet);
    const raiseSize = p.bet - h.currentBet;
    if (raiseSize >= h.minRaise) {
      // A full raise reopens the betting for everyone else.
      h.minRaise = raiseSize;
      for (const o of h.players) if (o !== p) o.acted = false;
    }
    if (p.bet > h.currentBet) h.currentBet = p.bet;
    else type = 'call';
  }
  p.acted = true;
  h.log.push({
    playerId: p.playerId,
    seat: p.seat,
    street: h.street as HandLogEntry['street'],
    type,
    added,
    betTo: p.bet,
    toCall,
    potBefore,
    auto,
  });
  return advanceFrom(s, p.seat, now);
};

// ---------------------------------------------------------------------------
// Moving the Hand on
// ---------------------------------------------------------------------------

const needsToAct = (h: HandState, p: HandPlayer) => !p.folded && !p.allIn && (!p.acted || p.bet < h.currentBet);

/** Passes the turn to the next player after `fromSeat` who still has to act, or ends the Street. */
const advanceFrom = (s: TableState, fromSeat: number, now: number): TableState => {
  const h = s.hand!;
  const live = h.players.filter((p) => !p.folded);
  if (live.length === 1) return finish(s, false);

  const next = clockwise(s.seats.length, fromSeat)
    .map((seat) => h.players.find((p) => p.seat === seat))
    .find((p): p is HandPlayer => !!p && needsToAct(h, p));
  if (next) {
    h.toAct = next.seat;
    h.deadline = now + s.config.actionMs;
    return s;
  }
  return settle(s, now, true);
};

/** Called when nobody on this Street still has to act: deal on, or show down. */
const settle = (s: TableState, now: number, streetOver: boolean): TableState => {
  const h = s.hand!;
  const live = h.players.filter((p) => !p.folded);
  if (live.length === 1) return finish(s, false);
  if (!streetOver) {
    // Someone folded out of turn: the current player may still be to act.
    const current = h.players.find((p) => p.seat === h.toAct);
    if (current && needsToAct(h, current)) return s;
    return advanceFrom(s, h.toAct ?? h.button, now);
  }

  const canBet = live.filter((p) => !p.allIn);
  if (h.street === 'river') return finish(s, true);
  if (canBet.length <= 1) {
    // Nobody left to bet against: run the board out.
    while (h.board.length < 5) h.board.push(...h.deck.splice(0, 1));
    return finish(s, true);
  }

  const nextStreet: Record<string, Street> = { preflop: 'flop', flop: 'turn', turn: 'river' };
  h.street = nextStreet[h.street];
  h.board.push(...h.deck.splice(0, h.street === 'flop' ? 3 : 1));
  for (const p of h.players) {
    p.bet = 0;
    p.acted = false;
  }
  h.currentBet = 0;
  h.minRaise = s.config.bigBlind;
  h.toAct = null;
  return advanceFrom(s, h.button, now);
};

const finish = (s: TableState, showdown: boolean): TableState => {
  const h = s.hand!;
  const shown: HandResult['shown'] = {};
  const categories: HandResult['categories'] = {};
  const entries = h.players.map((p) => {
    if (!showdown || p.folded) return { id: p.playerId, contributed: p.contributed, folded: p.folded };
    const value = evaluateHand([...p.holeCards, ...h.board]);
    shown[p.playerId] = p.holeCards;
    categories[p.playerId] = value.category;
    return { id: p.playerId, contributed: p.contributed, folded: false, hand: value };
  });
  const payouts = awardPots(entries);
  for (const [playerId, chips] of Object.entries(payouts)) {
    const i = seatOf(s, playerId);
    if (i !== -1) s.seats[i]!.chips += chips;
  }
  h.street = showdown ? 'showdown' : h.street;
  h.toAct = null;
  h.deadline = null;
  h.result = { payouts, shown, categories };
  return s;
};

// ---------------------------------------------------------------------------
// What a player sees
// ---------------------------------------------------------------------------

export interface SeatView {
  nickname: string;
  chips: number;
  status: SeatStatus;
  connected: boolean;
  /** In the current Hand. */
  dealtIn: boolean;
  folded: boolean;
  allIn: boolean;
  bet: number;
  position: Position | null;
  /** Hole cards shown at Showdown. */
  shownCards: Card[] | null;
  /** Chips won in the last Hand. */
  won: number;
  category: HandCategory | null;
}

export interface TableView {
  config: TableConfig;
  seats: (SeatView | null)[];
  hand: {
    number: number;
    button: number;
    street: Street;
    board: Card[];
    pot: number;
    currentBet: number;
    toAct: number | null;
    deadline: number | null;
    over: boolean;
    log: Omit<HandLogEntry, 'playerId'>[];
  } | null;
  you: {
    seat: number;
    holeCards: Card[];
    legal: LegalActions | null;
  } | null;
  /** The Host's seat, or null. */
  host: number | null;
  started: boolean;
}

/** The Table as one player may see it: no deck, no other player's hole cards until shown, no ids. */
export const viewFor = (state: TableState, playerId: string | null): TableView => {
  const h = state.hand;
  const names = h ? positionNames(h.players.length) : [];
  const seats = state.seats.map((seat, i): SeatView | null => {
    if (!seat) return null;
    const p = h?.players.find((x) => x.seat === i && x.playerId === seat.playerId);
    const k = p ? h!.players.indexOf(p) : -1;
    return {
      nickname: seat.nickname,
      chips: seat.chips,
      status: seat.status,
      connected: seat.connected,
      dealtIn: !!p,
      folded: p?.folded ?? false,
      allIn: p?.allIn ?? false,
      bet: h && !h.result ? (p?.bet ?? 0) : 0,
      // players[] starts left of the button, so the button is last.
      position: p ? names[(k + 1) % names.length] : null,
      shownCards: (p && h?.result?.shown[p.playerId]) ?? null,
      won: (p && h?.result?.payouts[p.playerId]) ?? 0,
      category: (p && h?.result?.categories[p.playerId]) ?? null,
    };
  });
  const mine = playerId ? h?.players.find((p) => p.playerId === playerId) : undefined;
  const yourSeat = playerId ? seatOf(state, playerId) : -1;
  return {
    config: state.config,
    seats,
    hand: h
      ? {
          number: h.number,
          button: h.button,
          street: h.street,
          board: h.board,
          pot: potTotal(h),
          currentBet: h.currentBet,
          toAct: h.toAct,
          deadline: h.deadline,
          over: !!h.result,
          log: h.log.map(({ playerId: _id, ...rest }) => rest),
        }
      : null,
    you:
      yourSeat === -1
        ? null
        : {
            seat: yourSeat,
            holeCards: mine?.holeCards ?? [],
            legal: playerId ? legalActions(state, playerId) : null,
          },
    host: state.host ? (seatOf(state, state.host) === -1 ? null : seatOf(state, state.host)) : null,
    started: !!state.started,
  };
};
