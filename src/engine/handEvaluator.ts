import { RANK_VALUES, type Card } from './types';

export type HandCategory =
  | 'high-card'
  | 'pair'
  | 'two-pair'
  | 'three-of-a-kind'
  | 'straight'
  | 'flush'
  | 'full-house'
  | 'four-of-a-kind'
  | 'straight-flush';

const CATEGORY_ORDER: HandCategory[] = [
  'high-card',
  'pair',
  'two-pair',
  'three-of-a-kind',
  'straight',
  'flush',
  'full-house',
  'four-of-a-kind',
  'straight-flush',
];

export const HAND_CATEGORY_LABELS: Record<HandCategory, string> = {
  'high-card': 'High card',
  pair: 'Pair',
  'two-pair': 'Two pair',
  'three-of-a-kind': 'Three of a kind',
  straight: 'Straight',
  flush: 'Flush',
  'full-house': 'Full house',
  'four-of-a-kind': 'Four of a kind',
  'straight-flush': 'Straight flush',
};

export interface HandValue {
  category: HandCategory;
  /** Category index followed by tie-breaking rank values, compared left to right. */
  score: number[];
}

const desc = (a: number, b: number) => b - a;

/** Highest card of the best straight in the given rank values, or 0 if none. */
const straightHigh = (values: number[]): number => {
  const present = new Set(values);
  if (present.has(14)) present.add(1); // ace plays low in the wheel
  for (let high = 14; high >= 5; high--) {
    let run = true;
    for (let v = high; v > high - 5; v--) {
      if (!present.has(v)) {
        run = false;
        break;
      }
    }
    if (run) return high;
  }
  return 0;
};

const make = (category: HandCategory, tiebreak: number[]): HandValue => ({
  category,
  score: [CATEGORY_ORDER.indexOf(category), ...tiebreak],
});

/** Exact rank of the best five-card hand among 5 to 7 cards. */
export const evaluateHand = (cards: Card[]): HandValue => {
  if (cards.length < 5 || cards.length > 7) {
    throw new Error(`evaluateHand needs 5 to 7 cards, got ${cards.length}`);
  }

  const values = cards.map((c) => RANK_VALUES[c.rank]).sort(desc);

  const bySuit = new Map<string, number[]>();
  for (const c of cards) {
    const list = bySuit.get(c.suit) ?? [];
    list.push(RANK_VALUES[c.rank]);
    bySuit.set(c.suit, list);
  }
  const flushValues = [...bySuit.values()].find((v) => v.length >= 5)?.sort(desc);

  if (flushValues) {
    const sf = straightHigh(flushValues);
    if (sf) return make('straight-flush', [sf]);
  }

  const counts = new Map<number, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  // Groups ordered by size, then by rank.
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const kickers = (exclude: number[], n: number) =>
    values.filter((v) => !exclude.includes(v)).filter((v, i, arr) => arr.indexOf(v) === i).slice(0, n);

  const [top, second] = groups;

  if (top[1] === 4) return make('four-of-a-kind', [top[0], ...kickers([top[0]], 1)]);

  if (top[1] === 3 && second && second[1] >= 2) return make('full-house', [top[0], second[0]]);

  if (flushValues) return make('flush', flushValues.slice(0, 5));

  const straight = straightHigh(values);
  if (straight) return make('straight', [straight]);

  if (top[1] === 3) return make('three-of-a-kind', [top[0], ...kickers([top[0]], 2)]);

  if (top[1] === 2 && second && second[1] === 2) {
    return make('two-pair', [top[0], second[0], ...kickers([top[0], second[0]], 1)]);
  }

  if (top[1] === 2) return make('pair', [top[0], ...kickers([top[0]], 3)]);

  return make('high-card', values.slice(0, 5));
};

/** Positive if a beats b, negative if b beats a, 0 for a tie. */
export const compareHands = (a: HandValue, b: HandValue): number => {
  for (let i = 0; i < Math.max(a.score.length, b.score.length); i++) {
    const diff = (a.score[i] ?? 0) - (b.score[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
};
