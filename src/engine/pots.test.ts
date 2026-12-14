import { describe, expect, it } from 'vitest';
import { awardPots, type PotEntry } from './pots';
import { evaluateHand } from './handEvaluator';
import { cards } from './testCards';

const board = '2c 7d 9h Js 4s';
const hand = (hole: string) => evaluateHand(cards(`${hole} ${board}`));

const STRONG = hand('As Ah'); // pair of aces
const MEDIUM = hand('Ks Kh'); // pair of kings
const WEAK = hand('3s 5h'); // jack high

describe('awardPots', () => {
  it('gives the whole pot to the best hand', () => {
    const entries: PotEntry[] = [
      { id: 'a', contributed: 100, folded: false, hand: STRONG },
      { id: 'b', contributed: 100, folded: false, hand: WEAK },
    ];
    expect(awardPots(entries)).toEqual({ a: 200 });
  });

  it("includes folded players' chips but never pays them", () => {
    const entries: PotEntry[] = [
      { id: 'a', contributed: 50, folded: false, hand: WEAK },
      { id: 'b', contributed: 50, folded: false, hand: MEDIUM },
      { id: 'c', contributed: 30, folded: true },
    ];
    expect(awardPots(entries)).toEqual({ b: 130 });
  });

  it('builds a side pot the short all-in player cannot win', () => {
    const entries: PotEntry[] = [
      { id: 'short', contributed: 20, folded: false, hand: STRONG },
      { id: 'b', contributed: 100, folded: false, hand: MEDIUM },
      { id: 'c', contributed: 100, folded: false, hand: WEAK },
    ];
    // main pot 60 -> short, side pot 160 -> b
    expect(awardPots(entries)).toEqual({ short: 60, b: 160 });
  });

  it('returns uncalled chips to the only player still eligible', () => {
    const entries: PotEntry[] = [
      { id: 'a', contributed: 40, folded: false, hand: WEAK },
      { id: 'b', contributed: 100, folded: false, hand: STRONG },
    ];
    expect(awardPots(entries)).toEqual({ b: 140 });
    const reversed: PotEntry[] = [
      { id: 'a', contributed: 40, folded: false, hand: STRONG },
      { id: 'b', contributed: 100, folded: false, hand: WEAK },
    ];
    expect(awardPots(reversed)).toEqual({ a: 80, b: 60 });
  });

  it('splits a tied pot evenly', () => {
    const entries: PotEntry[] = [
      { id: 'a', contributed: 50, folded: false, hand: STRONG },
      { id: 'b', contributed: 50, folded: false, hand: STRONG },
      { id: 'c', contributed: 50, folded: false, hand: WEAK },
    ];
    expect(awardPots(entries)).toEqual({ a: 75, b: 75 });
  });

  it('gives the odd chip to the first tied winner in entry order', () => {
    const entries: PotEntry[] = [
      { id: 'a', contributed: 25, folded: false, hand: STRONG },
      { id: 'b', contributed: 25, folded: false, hand: STRONG },
      { id: 'c', contributed: 1, folded: true },
    ];
    expect(awardPots(entries)).toEqual({ a: 26, b: 25 });
  });

  it('gives everything to the last player when everyone else folded (no hand needed)', () => {
    const entries: PotEntry[] = [
      { id: 'a', contributed: 10, folded: true },
      { id: 'b', contributed: 20, folded: false },
    ];
    expect(awardPots(entries)).toEqual({ b: 30 });
  });

  it('gives dead money above every live stack to the winner of the top pot', () => {
    const entries: PotEntry[] = [
      { id: 'c', contributed: 40, folded: false, hand: WEAK },
      { id: 'a', contributed: 40, folded: false, hand: STRONG },
      { id: 'b', contributed: 100, folded: true },
    ];
    expect(awardPots(entries)).toEqual({ a: 180 });
  });

  it('never creates or loses chips', () => {
    const entries: PotEntry[] = [
      { id: 'a', contributed: 13, folded: false, hand: MEDIUM },
      { id: 'b', contributed: 77, folded: true },
      { id: 'c', contributed: 50, folded: false, hand: MEDIUM },
      { id: 'd', contributed: 120, folded: false, hand: WEAK },
    ];
    const total = Object.values(awardPots(entries)).reduce((s, n) => s + n, 0);
    expect(total).toBe(13 + 77 + 50 + 120);
  });
});
