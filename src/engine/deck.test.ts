import { describe, expect, it } from 'vitest';
import { createDeck, dealCards } from './deck';

describe('createDeck', () => {
  it('has 52 distinct cards', () => {
    const deck = createDeck();
    expect(deck).toHaveLength(52);
    expect(new Set(deck.map((c) => `${c.rank}${c.suit}`)).size).toBe(52);
  });

  it('shuffles with the random source it is given', () => {
    const fixed = () => 0;
    expect(createDeck(fixed)).toEqual(createDeck(fixed));
    expect(createDeck(fixed)).not.toEqual(createDeck((n) => n - 1));
  });

  it('asks the random source only for valid indexes', () => {
    createDeck((n) => {
      expect(Number.isInteger(n) && n >= 1 && n <= 52).toBe(true);
      return n - 1;
    });
  });
});

describe('dealCards', () => {
  it('removes dealt cards from the top of the deck', () => {
    const deck = createDeck();
    const top = deck.slice(0, 2);
    expect(dealCards(deck, 2)).toEqual(top);
    expect(deck).toHaveLength(50);
  });
});
