import { compareHands, type HandValue } from './handEvaluator';

export interface PotEntry {
  id: string;
  /** Total chips this player put in during the Hand. */
  contributed: number;
  folded: boolean;
  /** Required for players still in the Hand at Showdown. */
  hand?: HandValue;
}

/**
 * Split the pot into main and side pots and award each to its best eligible hand.
 * Entries must be in odd-chip order (first seat left of the button first):
 * when a split pot does not divide evenly, earlier entries get the extra chips.
 * Returns chips won per player id; players who win nothing are omitted.
 */
export const awardPots = (entries: PotEntry[]): Record<string, number> => {
  const awards: Record<string, number> = {};
  const live = entries.filter((e) => !e.folded);
  if (live.length === 0) return awards;

  const levels = [...new Set(entries.map((e) => e.contributed).filter((c) => c > 0))].sort((a, b) => a - b);

  let previous = 0;
  let lastWinners: PotEntry[] = [];
  for (const level of levels) {
    const slice = level - previous;
    const pot = entries.reduce((sum, e) => sum + Math.min(slice, Math.max(0, e.contributed - previous)), 0);
    previous = level;
    if (pot === 0) continue;

    const eligible = live.filter((e) => e.contributed >= level);
    // Nobody still in reached this level (dead money): it goes with the pot below it.
    const contenders = eligible.length > 0 ? eligible : lastWinners.length > 0 ? lastWinners : live;

    let winners = contenders;
    if (contenders.length > 1) {
      if (contenders.some((e) => !e.hand)) {
        throw new Error('awardPots: every live player needs a hand at showdown');
      }
      let best = contenders[0];
      for (const e of contenders) if (compareHands(e.hand!, best.hand!) > 0) best = e;
      winners = contenders.filter((e) => compareHands(e.hand!, best.hand!) === 0);
    }
    lastWinners = winners;

    const share = Math.floor(pot / winners.length);
    let remainder = pot - share * winners.length;
    for (const w of winners) {
      const extra = remainder > 0 ? 1 : 0;
      remainder -= extra;
      awards[w.id] = (awards[w.id] ?? 0) + share + extra;
    }
  }

  return awards;
};
