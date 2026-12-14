import type { Card, Rank, Suit } from './types';

/** Returns a uniformly random integer in [0, n). */
export type RandomInt = (n: number) => number;

const SUITS: Suit[] = ['hearts', 'diamonds', 'clubs', 'spades'];
const RANKS: Rank[] = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

/** Unbiased random integer from the Web Crypto API (works in browsers and Workers). */
export const cryptoRandomInt: RandomInt = (n) => {
  const limit = Math.floor(0x100000000 / n) * n;
  const buf = new Uint32Array(1);
  do {
    crypto.getRandomValues(buf);
  } while (buf[0] >= limit);
  return buf[0] % n;
};

/** A shuffled 52-card deck (Fisher-Yates). */
export const createDeck = (randomInt: RandomInt = cryptoRandomInt): Card[] => {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) deck.push({ rank, suit });
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
};

/** Removes and returns the top `count` cards. Mutates the deck. */
export const dealCards = (deck: Card[], count: number): Card[] => deck.splice(0, count);
