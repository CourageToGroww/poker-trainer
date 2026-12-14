import type { Card, Rank, Suit } from './types';

const SUITS: Record<string, Suit> = { h: 'hearts', d: 'diamonds', c: 'clubs', s: 'spades' };

/** Parse shorthand like "Ah Td 9c" into cards. "T" means ten. Test helper only. */
export const cards = (spec: string): Card[] =>
  spec.trim().split(/\s+/).map((token) => {
    const rankChar = token.slice(0, -1);
    const suit = SUITS[token.slice(-1)];
    const rank = (rankChar === 'T' ? '10' : rankChar) as Rank;
    if (!suit) throw new Error(`Bad card: ${token}`);
    return { rank, suit };
  });
