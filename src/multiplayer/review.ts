/**
 * Hand Review: after a Multiplayer Hand, each of your decisions next to what
 * Coaching would have suggested at that moment. Built only from what you were
 * allowed to see (your cards, the board, the public betting).
 */
import type { TableView } from '../engine/table';
import type { Position } from '../engine/types';
import { evaluateBoardStrength, getOptimalAction } from '../engine/coaching';

export type Move = 'fold' | 'check' | 'call' | 'raise';

export interface ReviewItem {
  street: 'preflop' | 'flop' | 'turn' | 'river';
  action: Move;
  /** Chips you put in with this action. */
  amount: number;
  /** Your bet on this Street after acting. */
  betTo: number;
  toCall: number;
  /** Pot before you acted. */
  pot: number;
  /** Taken for you by the Action Clock or because you were away. */
  auto: boolean;
  /** Coaching's suggestion, in its own words. */
  coach: string;
  verdict: 'agree' | 'differ' | 'unclear';
}

const BOARD_AT = { preflop: 0, flop: 3, turn: 4, river: 5 } as const;

/** The moves a Coaching suggestion names, in the order it names them. */
export const coachMoves = (text: string): Move[] => {
  const found: Move[] = [];
  for (const word of text.match(/\b[A-Z0-9-]{3,}\b/g) ?? []) {
    const move: Move | null =
      word === 'FOLD' ? 'fold'
      : word === 'CHECK' ? 'check'
      : word === 'CALL' ? 'call'
      : word === 'RAISE' || word === 'BET' || word === '3-BET' ? 'raise'
      : null;
    if (move && !found.includes(move)) found.push(move);
  }
  return found;
};

export const buildReview = (view: TableView): ReviewItem[] => {
  const hand = view.hand;
  const you = view.you;
  if (!hand || !you || you.holeCards.length === 0) return [];
  const position = view.seats[you.seat]?.position as Position | null;
  if (!position) return [];

  return hand.log
    .filter((e) => e.seat === you.seat && e.type !== 'post')
    .map((e) => {
      const street = e.street;
      const board = hand.board.slice(0, BOARD_AT[street]);
      const strength = evaluateBoardStrength(you.holeCards, board);
      const potOdds = e.toCall > 0 ? (e.toCall / (e.potBefore + e.toCall)) * 100 : 0;
      const coach = getOptimalAction(strength, position, street, potOdds, e.toCall > 0, e.toCall);
      const moves = coachMoves(coach);
      const action = e.type as Move;
      return {
        street,
        action,
        amount: e.added,
        betTo: e.betTo,
        toCall: e.toCall,
        pot: e.potBefore,
        auto: e.auto,
        coach,
        verdict: moves.length === 0 ? 'unclear' : moves.includes(action) ? 'agree' : 'differ',
      };
    });
};
