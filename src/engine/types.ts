export type Suit = 'hearts' | 'diamonds' | 'clubs' | 'spades';
export type Rank = '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K' | 'A';
export type Street = 'preflop' | 'flop' | 'turn' | 'river' | 'showdown';
export type ActionType = 'fold' | 'check' | 'call' | 'raise' | 'all-in';
export type Position = 'BTN' | 'SB' | 'BB' | 'UTG' | 'UTG+1' | 'MP' | 'HJ' | 'CO';

export interface Card {
  rank: Rank;
  suit: Suit;
  hidden?: boolean;
}

export const RANK_VALUES: Record<Rank, number> = {
  '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, '10': 10,
  'J': 11, 'Q': 12, 'K': 13, 'A': 14,
};

export interface Player {
  id: string;
  name: string;
  chips: number;
  position: number;
  positionName: Position;
  cards: Card[];
  isActive: boolean;
  isDealer: boolean;
  isFolded: boolean;
  currentBet: number;
  hasActed: boolean;
  totalBetThisHand: number; // Track total contribution for side pot calculations
}

export interface ActionLogEntry {
  message: string;
  playerPosition: Position;
  action: ActionType;
  amount?: number;
  optimalAction?: string;
  handStrength?: number;
}
