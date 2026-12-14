import { describe, expect, it } from 'vitest';
import { compareHands, evaluateHand } from './handEvaluator';
import { cards } from './testCards';

describe('evaluateHand category', () => {
  it.each([
    ['Ah Kh Qh Jh Th 2c 3d', 'straight-flush'],
    ['9s 9h 9d 9c 2h 3c 5d', 'four-of-a-kind'],
    ['Ks Kh Kd 2c 2h 7c 8d', 'full-house'],
    ['Ah 9h 7h 4h 2h Kc Qd', 'flush'],
    ['9s 8h 7d 6c 5h 2c 2d', 'straight'],
    ['Qs Qh Qd 9c 5h 3c 2d', 'three-of-a-kind'],
    ['Js Jh 4d 4c Ah 3c 2d', 'two-pair'],
    ['Ts Th 8d 6c 4h 3c 2d', 'pair'],
    ['As Jh 9d 7c 5h 3c 2d', 'high-card'],
  ])('%s is %s', (spec, category) => {
    expect(evaluateHand(cards(spec)).category).toBe(category);
  });

  it('recognises the wheel (A-2-3-4-5) as a straight', () => {
    expect(evaluateHand(cards('Ah 2c 3d 4s 5h Kd Qc')).category).toBe('straight');
  });

  it('recognises a steel wheel as a straight flush', () => {
    expect(evaluateHand(cards('Ah 2h 3h 4h 5h Kd Qc')).category).toBe('straight-flush');
  });

  it('does not wrap straights around the ace (Q-K-A-2-3)', () => {
    expect(evaluateHand(cards('Qh Kc Ad 2s 3h 8d 9c')).category).toBe('high-card');
  });

  it('does not call a flush plus a separate straight a straight flush', () => {
    expect(evaluateHand(cards('9h 8h 7h 6c 5d 2h 3h')).category).toBe('flush');
  });

  it('works with five cards', () => {
    expect(evaluateHand(cards('2h 2c 2d 7s 7h')).category).toBe('full-house');
  });
});

describe('compareHands', () => {
  const cmp = (a: string, b: string) => Math.sign(compareHands(evaluateHand(cards(a)), evaluateHand(cards(b))));

  it('ranks a flush above a straight', () => {
    expect(cmp('Ah 9h 7h 4h 2h Kc Qd', '9s 8h 7d 6c 5h 2c 2d')).toBe(1);
  });

  it('breaks a pair tie on kicker', () => {
    expect(cmp('As Ah Kd 7c 5h 3c 2d', 'Ac Ad Qd 7c 5h 3c 2d')).toBe(1);
  });

  it('the wheel loses to a six-high straight', () => {
    expect(cmp('Ah 2c 3d 4s 5h Jd Qc', '2h 3c 4d 5s 6h Jd Qc')).toBe(-1);
  });

  it('ranks two pair by top pair, then second pair, then kicker', () => {
    expect(cmp('Ks Kh 3d 3c Ah 8c 9d', 'Qs Qh Jd Jc Ah 8c 9d')).toBe(1);
    expect(cmp('Ks Kh 4d 4c 2h 8c 9d', 'Kc Kd 3d 3c Ah 8c 9d')).toBe(1);
    expect(cmp('Ks Kh 4d 4c Ah 8c 9d', 'Kc Kd 4s 4h Qh 8c 9d')).toBe(1);
  });

  it('ranks full houses by trips first', () => {
    expect(cmp('3s 3h 3d 2c 2h 8c 9d', '2s 2d 2c As Ah 8c 9d')).toBe(1);
  });

  it('only the best five cards count (board plays = tie)', () => {
    expect(cmp('2c 3d As Ks Qs Js Ts', '4c 5d As Ks Qs Js Ts')).toBe(0);
  });

  it('flush compares all five cards', () => {
    expect(cmp('Ah Jh 9h 6h 3h', 'Ad Jd 9d 6d 2d')).toBe(1);
  });
});
