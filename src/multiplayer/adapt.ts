/**
 * Turns a player's view of a Multiplayer Table into the seats the shared
 * TableView draws. You always sit at the bottom (slot 0); everyone else is
 * spread evenly around the 8 slots of the oval.
 */
import type { Card, Position } from '../engine/types';
import type { TableView } from '../engine/table';
import { HAND_CATEGORY_LABELS } from '../engine/handEvaluator';
import type { SeatPlayer } from '../ui/Table';

const SLOTS = 8;

export const slotFor = (seat: number, yourSeat: number, seatCount: number): number => {
  const rel = (seat - yourSeat + seatCount) % seatCount;
  return Math.round((rel * SLOTS) / seatCount) % SLOTS;
};

const FACE_DOWN: Card[] = [
  { rank: '2', suit: 'spades', hidden: true },
  { rank: '3', suit: 'spades', hidden: true },
];

export interface SeatClock {
  slot: number;
  totalMs: number;
  elapsedMs: number;
}

export interface Winner {
  slot: number;
  name: string;
  amount: number;
  /** Best hand shown, in words; null when everyone else folded. */
  hand: string | null;
}

/** `now` is the server's clock (local time plus the measured offset). */
export const seatsForView = (view: TableView, now: number): { players: SeatPlayer[]; clock: SeatClock | null; winners: Winner[] } => {
  const you = view.you?.seat ?? 0;
  const n = view.seats.length;
  const hand = view.hand;
  const live = !!hand && !hand.over;

  const players: SeatPlayer[] = [];
  const winners: Winner[] = [];
  view.seats.forEach((seat, i) => {
    if (!seat) return;
    const slot = slotFor(i, you, n);
    const isYou = i === you && !!view.you;
    let cards: Card[] = [];
    if (seat.shownCards) cards = seat.shownCards;
    else if (isYou) cards = view.you!.holeCards;
    else if (seat.dealtIn && !seat.folded) cards = FACE_DOWN;

    const note =
      !view.started && view.host === i
        ? 'Host'
        : !seat.connected
          ? 'Away'
          : seat.status === 'sitting-out'
            ? 'Sitting out'
            : live && !seat.dealtIn
              ? 'Next hand'
              : undefined;

    players.push({
      id: `seat-${i}`,
      name: seat.nickname,
      chips: seat.chips,
      position: slot,
      positionName: (seat.position ?? seat.nickname.slice(0, 2).toUpperCase()) as Position,
      cards,
      isActive: live && hand!.toAct === i,
      isDealer: !!hand && hand.button === i,
      isFolded: seat.folded || (live && !seat.dealtIn),
      currentBet: seat.bet,
      hasActed: false,
      totalBetThisHand: 0,
      note,
    });

    if (hand?.over && seat.won > 0) {
      winners.push({ slot, name: seat.nickname, amount: seat.won, hand: seat.category ? HAND_CATEGORY_LABELS[seat.category] : null });
    }
  });

  const clock =
    live && hand!.toAct !== null && hand!.deadline !== null
      ? {
          slot: slotFor(hand!.toAct, you, n),
          totalMs: view.config.actionMs,
          elapsedMs: Math.min(view.config.actionMs, Math.max(0, view.config.actionMs - (hand!.deadline - now))),
        }
      : null;

  return { players, clock, winners };
};
