import { RANK_VALUES, type Card, type Position, type Street } from './types';

// Heuristic coaching and bot logic. Not used to decide Showdown winners; see handEvaluator.

export interface BoardTexture {
  wetness: number;            // 0-100, how draw-heavy
  connectedness: number;      // 0-100, straight draw potential
  pairedness: number;         // 0 = unpaired, 1 = paired, 2 = trips
  suitedness: number;         // 0-3, number of same suit
  highCard: number;           // Highest card rank value
  lowCard: number;            // Lowest card rank value
  hasFlushDraw: boolean;
  hasStraightDraw: boolean;
  isMonotone: boolean;        // All same suit
  isRainbow: boolean;         // All different suits
}

export interface DrawEquity {
  flushOuts: number;
  straightOuts: number;
  totalOuts: number;
  equity: number;             // Approximate % to improve
  impliedOdds: number;        // Adjusted for future betting
}

export const analyzeBoardTexture = (communityCards: Card[]): BoardTexture => {
  if (communityCards.length === 0) {
    return {
      wetness: 50, connectedness: 50, pairedness: 0, suitedness: 0,
      highCard: 0, lowCard: 0, hasFlushDraw: false, hasStraightDraw: false,
      isMonotone: false, isRainbow: true,
    };
  }

  const ranks = communityCards.map(c => RANK_VALUES[c.rank]).sort((a, b) => b - a);
  const suits = communityCards.map(c => c.suit);
  const suitCounts: Record<string, number> = {};
  suits.forEach(s => suitCounts[s] = (suitCounts[s] || 0) + 1);
  const maxSuitCount = Math.max(...Object.values(suitCounts));

  // Check for pairs
  const rankCounts: Record<number, number> = {};
  ranks.forEach(r => rankCounts[r] = (rankCounts[r] || 0) + 1);
  const maxRankCount = Math.max(...Object.values(rankCounts));
  const pairedness = maxRankCount - 1;

  // Check connectedness (gaps between cards)
  const uniqueRanks = [...new Set(ranks)].sort((a, b) => a - b);
  let connectedness = 0;
  for (let i = 0; i < uniqueRanks.length - 1; i++) {
    const gap = uniqueRanks[i + 1] - uniqueRanks[i];
    if (gap <= 2) connectedness += (3 - gap) * 20;
  }
  // Check for wheel potential (A-2-3-4-5)
  if (uniqueRanks.includes(14) && uniqueRanks.some(r => r <= 5)) {
    connectedness += 15;
  }
  connectedness = Math.min(100, connectedness);

  // Wetness = flush draws + straight draws
  const hasFlushDraw = maxSuitCount >= 2;
  const hasStraightDraw = connectedness >= 30;
  let wetness = hasFlushDraw ? 10 : 0;
  wetness += hasStraightDraw ? 10 : 0;
  if (maxSuitCount >= 3) wetness += 50;
  else if (maxSuitCount === 2) wetness += 25;
  wetness += connectedness * 0.5;
  if (pairedness > 0) wetness -= 20; // Paired boards are drier
  wetness = Math.max(0, Math.min(100, wetness));

  return {
    wetness,
    connectedness,
    pairedness,
    suitedness: maxSuitCount,
    highCard: ranks[0] || 0,
    lowCard: ranks[ranks.length - 1] || 0,
    hasFlushDraw: maxSuitCount >= 2,
    hasStraightDraw: connectedness >= 30,
    isMonotone: maxSuitCount >= 3,
    isRainbow: Object.keys(suitCounts).length === communityCards.length,
  };
};

// Calculate draw equity
export const calculateDrawEquity = (holeCards: Card[], communityCards: Card[]): DrawEquity => {
  if (communityCards.length === 0 || communityCards.length >= 5) {
    return { flushOuts: 0, straightOuts: 0, totalOuts: 0, equity: 0, impliedOdds: 0 };
  }

  const allCards = [...holeCards, ...communityCards];
  const suits = allCards.map(c => c.suit);
  const ranks = allCards.map(c => RANK_VALUES[c.rank]);

  // Flush outs
  const suitCounts: Record<string, number> = {};
  suits.forEach(s => suitCounts[s] = (suitCounts[s] || 0) + 1);
  const maxSuit = Object.entries(suitCounts).sort((a, b) => b[1] - a[1])[0];
  let flushOuts = 0;
  if (maxSuit && maxSuit[1] === 4) flushOuts = 9; // 4 to a flush = 9 outs
  else if (maxSuit && maxSuit[1] === 3 && communityCards.length <= 3) flushOuts = 2; // Backdoor

  // Straight outs (simplified)
  const uniqueRanks = [...new Set(ranks)].sort((a, b) => a - b);
  let straightOuts = 0;
  
  // Check for open-ended straight draw
  for (let i = 0; i <= uniqueRanks.length - 4; i++) {
    const consecutive = uniqueRanks.slice(i, i + 4);
    if (consecutive[3] - consecutive[0] === 3) {
      straightOuts = 8; // Open-ended = 8 outs
      break;
    }
  }
  
  // Check for gutshot
  if (straightOuts === 0) {
    for (let target = 5; target <= 14; target++) {
      const needed = [target - 4, target - 3, target - 2, target - 1, target];
      const have = needed.filter(r => uniqueRanks.includes(r) || (r === 1 && uniqueRanks.includes(14)));
      if (have.length === 4) {
        straightOuts = 4; // Gutshot = 4 outs
        break;
      }
    }
  }

  // Remove duplicate outs (straight flush potential)
  const totalOuts = flushOuts + straightOuts - (flushOuts > 0 && straightOuts > 0 ? 2 : 0);
  
  // Equity approximation (rule of 2 and 4)
  const multiplier = communityCards.length === 3 ? 4 : 2;
  const equity = Math.min(totalOuts * multiplier, 60);
  
  // Implied odds boost for hidden draws
  const impliedOdds = equity * 1.2;

  return { flushOuts, straightOuts, totalOuts, equity, impliedOdds };
};

// GTO-inspired range percentages by position (% of hands to play)
export const GTO_RANGES: Record<Position, { open: number; call: number; threeBet: number }> = {
  'UTG': { open: 12, call: 8, threeBet: 4 },
  'UTG+1': { open: 14, call: 9, threeBet: 4.5 },
  'MP': { open: 18, call: 11, threeBet: 5 },
  'HJ': { open: 22, call: 13, threeBet: 6 },
  'CO': { open: 28, call: 16, threeBet: 8 },
  'BTN': { open: 42, call: 22, threeBet: 10 },
  'SB': { open: 35, call: 18, threeBet: 9 },
  'BB': { open: 25, call: 35, threeBet: 11 },
};

// Aggression factors by street (how much to multiply base aggression)
export const STREET_AGGRESSION: Record<Street, number> = {
  'preflop': 1.0,
  'flop': 1.2,
  'turn': 1.4,
  'river': 1.6,
  'showdown': 1.0,
};

// --- Hand Evaluation ---


export const getHandStrength = (cards: Card[]): number => {
  if (cards.length < 2) return 0;
  const [c1, c2] = cards;
  const high = Math.max(RANK_VALUES[c1.rank], RANK_VALUES[c2.rank]);
  const low = Math.min(RANK_VALUES[c1.rank], RANK_VALUES[c2.rank]);
  const suited = c1.suit === c2.suit;
  const paired = c1.rank === c2.rank;

  let strength = 0;

  // Pocket pairs
  if (paired) {
    strength = 50 + high * 3;
    if (high >= 10) strength += 20; // Premium pairs
    if (high >= 13) strength += 15; // AA, KK
  } else {
    // High cards
    strength = high + low * 0.5;
    if (suited) strength += 8;

    // Connected cards
    const gap = high - low;
    if (gap === 1) strength += 6;
    else if (gap === 2) strength += 3;
    else if (gap === 3) strength += 1;

    // Broadway cards
    if (high >= 10 && low >= 10) strength += 15;

    // Ace-high hands
    if (high === 14) {
      strength += 10;
      if (low >= 10) strength += 10; // AK, AQ, AJ, AT
    }
  }

  return Math.min(100, strength);
};

export const evaluateBoardStrength = (holeCards: Card[], communityCards: Card[]): number => {
  if (communityCards.length === 0) return getHandStrength(holeCards);

  const allCards = [...holeCards, ...communityCards];
  let strength = getHandStrength(holeCards);

  // Check for pairs, trips, etc. with board
  const rankCounts: Record<string, number> = {};
  allCards.forEach(c => {
    rankCounts[c.rank] = (rankCounts[c.rank] || 0) + 1;
  });

  const counts = Object.values(rankCounts).sort((a, b) => b - a);
  if (counts[0] === 4) strength += 80; // Quads
  else if (counts[0] === 3 && counts[1] === 2) strength += 70; // Full house
  else if (counts[0] === 3) strength += 50; // Trips
  else if (counts[0] === 2 && counts[1] === 2) strength += 30; // Two pair
  else if (counts[0] === 2) strength += 15; // Pair

  // Check for flush
  const suitCounts: Record<string, number> = {};
  allCards.forEach(c => {
    suitCounts[c.suit] = (suitCounts[c.suit] || 0) + 1;
  });
  if (Object.values(suitCounts).some(c => c >= 5)) strength += 60;

  // Check for straight potential
  const uniqueRanks = [...new Set(allCards.map(c => RANK_VALUES[c.rank]))].sort((a, b) => a - b);
  for (let i = 0; i <= uniqueRanks.length - 5; i++) {
    if (uniqueRanks[i + 4] - uniqueRanks[i] === 4) strength += 55;
  }

  return Math.min(100, strength);
};

// --- Position Strategy ---

export const getPositionStrategy = (position: Position, street: Street): string => {
  const strategies: Record<Position, Record<Street, string>> = {
    'UTG': {
      'preflop': 'UTG (Under The Gun): Play TIGHT. Only open with premium hands (AA-TT, AK, AQ). You act first with 7 players behind - discipline is key.',
      'flop': 'UTG: Continuation bet with strong hands. Check-fold weak hands. Position disadvantage means you need stronger holdings.',
      'turn': 'UTG: Narrow your range. Only continue with made hands or strong draws. Pot control with medium strength.',
      'river': 'UTG: Value bet strong hands, check-call medium hands. Avoid bluffing from early position.',
      'showdown': 'Hand complete. Review your decisions against optimal play.'
    },
    'UTG+1': {
      'preflop': 'UTG+1: Still early position. Play tight but slightly wider than UTG. Add 99, AJs to your range.',
      'flop': 'UTG+1: Similar to UTG. C-bet strong hands, check weak ones. Still at positional disadvantage.',
      'turn': 'UTG+1: Narrow your range. Only continue with made hands or strong draws.',
      'river': 'UTG+1: Value bet strong hands. Avoid bluffing without strong reads.',
      'showdown': 'Hand complete. Review your decisions against optimal play.'
    },
    'MP': {
      'preflop': 'MP (Middle Position): Slightly wider than UTG. Add 99-77, AJ, KQ to your range. Still be cautious.',
      'flop': 'MP: Semi-bluff with draws, value bet made hands. Watch for late position aggression.',
      'turn': 'MP: Evaluate board texture. Bet for value or check to control pot size.',
      'river': 'MP: Make disciplined folds to aggression. Value bet thinly against passive players.',
      'showdown': 'Hand complete. Review your decisions against optimal play.'
    },
    'CO': {
      'preflop': 'CO (Cutoff): Wide stealing range when folded to you. Open 22+, suited connectors, most broadways.',
      'flop': 'CO: Attack weakness. C-bet frequently when checked to. Float with position.',
      'turn': 'CO: Apply pressure with position advantage. Double-barrel with equity.',
      'river': 'CO: Bluff catch effectively. Your position lets you make better decisions.',
      'showdown': 'Hand complete. Review your decisions against optimal play.'
    },
    'HJ': {
      'preflop': 'HJ (Hijack): Similar to CO but slightly tighter. Good stealing position.',
      'flop': 'HJ: Play aggressively with position. C-bet bluff on dry boards.',
      'turn': 'HJ: Barrel with equity or give up. Avoid spewy plays.',
      'river': 'HJ: Thin value bets are profitable here. Bluff selectively.',
      'showdown': 'Hand complete. Review your decisions against optimal play.'
    },
    'BTN': {
      'preflop': 'BTN (Button): BEST position! Open very wide (40%+ of hands). Steal blinds aggressively.',
      'flop': 'BTN: C-bet liberally. You always act last - huge advantage. Float and raise light.',
      'turn': 'BTN: Continue aggression. Your position makes opponents uncomfortable.',
      'river': 'BTN: Maximum flexibility. Bluff more, value bet thinner. Own this street.',
      'showdown': 'Hand complete. Review your decisions against optimal play.'
    },
    'SB': {
      'preflop': 'SB (Small Blind): Worst position postflop. 3-bet or fold vs opens. Complete vs limps selectively.',
      'flop': 'SB: Play defensively. Check-raise strong hands. Donk bet rarely.',
      'turn': 'SB: Be prepared to check-call or check-fold. Leading is usually weak.',
      'river': 'SB: Value bet strong hands. Check-call medium strength. Tough spot overall.',
      'showdown': 'Hand complete. Review your decisions against optimal play.'
    },
    'BB': {
      'preflop': 'BB (Big Blind): Defend your blind! You have pot odds. Call with wide range vs steals.',
      'flop': 'BB: Check-raise for value and as bluffs. Donk bet sometimes with strong hands.',
      'turn': 'BB: Continue aggression if you took the lead. Otherwise play fit-or-fold.',
      'river': 'BB: Showdown value is key. Bluff catch vs aggressive players.',
      'showdown': 'Hand complete. Review your decisions against optimal play.'
    }
  };

  return strategies[position]?.[street] || 'Play solid poker based on your hand strength and position.';
};

export const getOptimalAction = (
  handStrength: number,
  position: Position,
  street: Street,
  potOdds: number,
  facingBet: boolean,
  _betAmount: number
): string => {
  // GTO-inspired recommendations with detailed position explanations
  if (street === 'preflop') {
    if (handStrength >= 85) return 'RAISE 3-4x BB - Premium hand, build the pot!';
    if (handStrength >= 70) return facingBet ? 'CALL or 3-BET - Strong hand, play aggressively' : 'RAISE 2.5-3x BB';
    if (handStrength >= 50) {
      if (position === 'BTN' || position === 'CO') return 'RAISE to steal or CALL if raised - Late position gives you info advantage';
      if (position === 'UTG') return facingBet ? 'FOLD - UTG needs top 15% hands, too many players left to act' : 'FOLD - UTG requires premium hands (top 10-15%) as 6 players act after you';
      if (position === 'MP') return facingBet ? 'FOLD - MP needs strong hands, still 4-5 players behind' : 'FOLD - MP position too early for marginal hands';
      if (position === 'HJ') return facingBet ? 'CALL if pot odds good, else FOLD' : 'Consider RAISE with suited connectors, otherwise FOLD';
      return facingBet ? 'CALL if pot odds good, else FOLD' : 'FOLD from early position';
    }
    if (handStrength >= 30) {
      if (position === 'BTN' || position === 'CO') return facingBet ? 'FOLD to aggression - Hand can\'t stand a raise' : 'RAISE to steal blinds - Late position advantage';
      if (position === 'SB') return facingBet ? 'FOLD - SB is worst postflop position' : 'Complete or RAISE to isolate BB';
      if (position === 'BB') return facingBet ? 'FOLD unless getting 4:1+ odds' : 'CHECK your option - Free card!';
      if (position === 'UTG') return `FOLD - ${Math.round(handStrength)}% hand strength is too weak for UTG. Need 65%+ to open from first position (pairs 77+, AQ+, KQs)`;
      if (position === 'MP') return `FOLD - ${Math.round(handStrength)}% too weak for MP. With 4-5 players behind, need 55%+ hands (pairs 55+, AJ+, KQ, suited connectors)`;
      if (position === 'HJ') return `FOLD - ${Math.round(handStrength)}% marginal for HJ. Need 45%+ (pairs 33+, AT+, suited broadway)`;
      return 'FOLD - Hand too weak for this position';
    }
    // Very weak hands
    if (position === 'UTG') return `FOLD - ${Math.round(handStrength)}% is unplayable from UTG. First to act = tightest range. You need AA-77, AK-AQ, KQs type hands`;
    if (position === 'MP') return `FOLD - ${Math.round(handStrength)}% is unplayable from MP. Still early position with many players behind`;
    if (position === 'HJ') return `FOLD - ${Math.round(handStrength)}% too weak even for Hijack. Save chips for better spots`;
    if (position === 'CO') return `FOLD - ${Math.round(handStrength)}% too weak even for Cutoff. Need at least 30% hand to steal`;
    if (position === 'BTN') return `FOLD - ${Math.round(handStrength)}% unplayable even on Button. Best position but still need some equity`;
    if (position === 'SB') return `FOLD - ${Math.round(handStrength)}% trash hand. SB is worst position postflop, don't invest more`;
    if (position === 'BB') return facingBet ? `FOLD - ${Math.round(handStrength)}% can't defend even with position in pot` : 'CHECK - See free flop with any two cards';
    return 'FOLD - Hand too weak for this position';
  }

  // Postflop
  if (handStrength >= 80) return 'BET/RAISE for value - You likely have the best hand';
  if (handStrength >= 60) return facingBet ? 'CALL - Good hand but be cautious of raises' : 'BET 50-75% pot for value';
  if (handStrength >= 40) return facingBet ? `CALL if pot odds > ${Math.round(potOdds)}% - You have ${Math.round(handStrength)}% equity` : 'CHECK - Pot control with medium strength';
  if (handStrength >= 20) return facingBet ? `FOLD - ${Math.round(handStrength)}% equity can't call ${Math.round(potOdds)}% pot odds profitably` : 'CHECK - No value betting weak hands';
  return `CHECK/FOLD - Only ${Math.round(handStrength)}% equity, minimize losses and wait for better spot`;
};

