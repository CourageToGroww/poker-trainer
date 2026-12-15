import React, { useState } from 'react';
import { ChevronUp } from 'lucide-react';
import type { ActionLogEntry, Position, Street } from '../engine/types';

export interface CoachAdvice {
  recommendation: string;
  position: Position;
  potOdds: number;
  handStrength: number;
  street: Street;
  facingBet: boolean;
  callAmount: number;
  pot: number;
}

const POSITIONS: { abbr: Position; name: string; desc: string }[] = [
  { abbr: 'UTG', name: 'Under the gun', desc: 'First to act preflop. Play very tight (top 10-15% hands).' },
  { abbr: 'UTG+1', name: 'UTG+1', desc: 'Second to act preflop. Still very early, play tight (top 12-18%).' },
  { abbr: 'MP', name: 'Middle position', desc: 'Middle ground. Slightly wider than UTG (top 15-20%).' },
  { abbr: 'HJ', name: 'Hijack', desc: 'Two before button. Can start opening wider (top 20-25%).' },
  { abbr: 'CO', name: 'Cutoff', desc: 'One before button. Very strong position (top 25-30%).' },
  { abbr: 'BTN', name: 'Button (dealer)', desc: 'Best position. Acts last postflop. Can play widest range.' },
  { abbr: 'SB', name: 'Small blind', desc: 'Worst position. Posts half blind, acts first postflop. Play tight.' },
  { abbr: 'BB', name: 'Big blind', desc: 'Posts full blind. Gets to act last preflop. Defend vs steals.' },
];

const why = (a: CoachAdvice): string => {
  if (a.handStrength >= 70) return 'Strong hand - build the pot for value!';
  if (a.handStrength >= 50) {
    if (!a.facingBet) return 'Medium strength - bet for value or protection.';
    return a.potOdds <= 30 ? 'Decent hand with good pot odds - profitable call.' : 'Marginal spot - consider position and opponent tendencies.';
  }
  if (a.handStrength >= 30) {
    if (a.facingBet) return a.potOdds <= 25 ? 'Drawing hand with good odds - call to see more cards.' : 'Weak hand facing aggression - usually fold.';
    return a.position === 'BTN' || a.position === 'CO' ? 'Late position - can bet as a semi-bluff.' : 'Check and see a free card.';
  }
  return a.facingBet ? 'Weak hand - fold and wait for a better spot.' : 'Check - no value in betting with this hand.';
};

const oddsTip = (potOdds: number): { tip: string; hands: string } => {
  if (potOdds <= 20)
    return {
      tip: 'Excellent pot odds! You only need ~20% equity to call profitably.',
      hands: 'Call with: Any pair, any draw (flush/straight), two overcards, suited connectors. Even weak draws are profitable here!',
    };
  if (potOdds <= 25)
    return {
      tip: 'Good pot odds. You need ~25% equity - many drawing hands qualify.',
      hands: 'Call with: Pairs, flush draws (35% equity), open-ended straight draws (31%), gutshots with overcards.',
    };
  if (potOdds <= 33)
    return {
      tip: 'Decent pot odds. You need ~33% equity to break even.',
      hands: 'Call with: Strong draws (flush+pair, combo draws), medium pairs, top pair weak kicker. Fold weak gutshots.',
    };
  if (potOdds <= 40)
    return {
      tip: 'Marginal pot odds. You need ~40% equity - be selective.',
      hands: 'Call with: Strong made hands (top pair good kicker+), nut flush draws, strong combo draws. Fold most speculative hands.',
    };
  return {
    tip: 'Poor pot odds. You need 40%+ equity - only continue with strong hands.',
    hands: 'Call with: Two pair+, sets, nut draws only. Fold marginal hands - the price is too high!',
  };
};

const drawOdds = (street: Street): string => {
  if (street === 'preflop') return 'Preflop: Focus on hand strength and position. Premium pairs (AA-QQ) ~80% vs random hand.';
  if (street === 'flop') return 'Common draws (2 cards to come): Flush draw ~35%, OESD ~31%, Gutshot ~17%, Overcards ~24%';
  if (street === 'turn') return 'Common draws (1 card to come): Flush draw ~19%, OESD ~17%, Gutshot ~9%, Overcards ~13%';
  return "River: No more cards - you either have the best hand or you don't!";
};

/** "RAISE 2.5-3x BB - reason" -> ["RAISE 2.5-3x BB", "reason"] */
const splitAdvice = (text: string): [string, string] => {
  const i = text.indexOf(' - ');
  return i === -1 ? [text, ''] : [text.slice(0, i), text.slice(i + 3)];
};

const Figure: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="flex items-baseline justify-between gap-3 border-t border-ivory/10 py-2">
    <dt className="text-[13px] text-mute">{label}</dt>
    <dd className="text-[15px] font-bold tabular-nums">{value}</dd>
  </div>
);

const CoachBody: React.FC<Props> = ({ advice, positionTip, log, waitingFor }) => {
  const [chartOpen, setChartOpen] = useState(false);
  const facing = advice && advice.facingBet && advice.callAmount > 0;
  const total = advice ? advice.pot + advice.callAmount : 0;
  const odds = facing ? oddsTip(advice!.potOdds) : null;

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="coach-now">
        <h2 id="coach-now" className="sr-only">
          Coach
        </h2>
        {advice ? (
          <>
            {(() => {
              const [move, reason] = splitAdvice(advice.recommendation);
              return (
                <p className="text-[17px] leading-snug">
                  {!advice.recommendation.includes(advice.position) && (
                    <span className="font-semibold text-mute">From {advice.position}: </span>
                  )}
                  <strong className="font-extrabold text-sage">{move}</strong>
                  {reason && <span className="text-ivory"> {reason}</span>}
                </p>
              );
            })()}
            <p className="mt-2 text-[14px] leading-relaxed text-mute">{why(advice)}</p>
            <dl className="mt-4">
              <Figure label="Hand strength" value={`${advice.handStrength.toFixed(0)}%`} />
              {facing && <Figure label="Pot odds" value={`${advice.potOdds.toFixed(1)}%`} />}
              <Figure label="To call" value={facing ? `$${advice.callAmount.toLocaleString()}` : 'Nothing'} />
              <Figure label="Pot" value={`$${advice.pot.toLocaleString()}`} />
            </dl>
          </>
        ) : (
          <p className="text-[15px] leading-relaxed text-mute">{waitingFor ?? 'The coach speaks up when it is your turn.'}</p>
        )}
      </section>

      {facing && odds && (
        <section aria-labelledby="coach-odds">
          <h2 id="coach-odds" className="label mb-2">
            Pot odds
          </h2>
          <p className="rounded-lg bg-room-3 px-3 py-2.5 text-[14px] tabular-nums leading-relaxed">
            ${advice!.callAmount.toLocaleString()} to call ÷ ${total.toLocaleString()} total pot ={' '}
            <strong className="text-sage">{advice!.potOdds.toFixed(1)}%</strong>
          </p>
          <p className="mt-2 text-[14px] leading-relaxed">{odds.tip}</p>
          <p className="mt-1 text-[14px] leading-relaxed text-mute">
            You need to win {advice!.potOdds.toFixed(0)}% of the time to break even on this call.
          </p>
          <p className="mt-2 text-[14px] leading-relaxed text-mute">{odds.hands}</p>
          <p className="mt-2 text-[13px] leading-relaxed text-faint">{drawOdds(advice!.street)}</p>
        </section>
      )}

      {positionTip && (
        <section aria-labelledby="coach-pos">
          <h2 id="coach-pos" className="label mb-2">
            Position
          </h2>
          <p className="text-[14px] leading-relaxed text-mute">{positionTip}</p>
          <button
            type="button"
            className="mt-2 min-h-[40px] text-[13px] font-semibold text-sage underline decoration-sage/40 underline-offset-4 hover:decoration-sage"
            onClick={() => setChartOpen((v) => !v)}
            aria-expanded={chartOpen}
          >
            {chartOpen ? 'Hide position chart' : 'Show position chart'}
          </button>
          {chartOpen && (
            <div className="mt-2">
              <p className="mb-2 text-[13px] text-faint">Order of action preflop: UTG → UTG+1 → MP → HJ → CO → BTN → SB → BB</p>
              <dl>
                {POSITIONS.map((p) => (
                  <div key={p.abbr} className="grid grid-cols-[56px_1fr] gap-2 border-t border-ivory/10 py-2">
                    <dt className="text-[13px] font-extrabold">{p.abbr}</dt>
                    <dd className="text-[13px] leading-relaxed text-mute">
                      <span className="text-ivory">{p.name}.</span> {p.desc}
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="mt-2 text-[13px] leading-relaxed text-mute">
                Position is EVERYTHING in poker. Late position (CO, BTN) can see what others do first, giving a huge information advantage.
              </p>
            </div>
          )}
        </section>
      )}

      <section aria-labelledby="coach-log">
        <h2 id="coach-log" className="label mb-2">
          This hand
        </h2>
        <ol className="flex flex-col">
          {log.map((entry, i) => {
            const street = /^---\s*(.+?)\s*---$/.exec(entry.message);
            if (street)
              return (
                <li key={i} className="mt-3 border-b border-ivory/10 pb-1 text-[12px] font-bold text-ivory/80 first:mt-0">
                  {street[1]}
                </li>
              );
            return (
              <li key={i} className="py-1 text-[14px] leading-snug text-mute">
                {entry.message}
                {entry.optimalAction && (
                  <span className="mt-0.5 block text-[13px] text-sage/90">Coach: {entry.optimalAction}</span>
                )}
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
};

interface Props {
  advice: CoachAdvice | null;
  positionTip: string;
  log: ActionLogEntry[];
  waitingFor?: string;
}

/** Desktop: a column beside the table. */
export const CoachColumn: React.FC<Props> = (props) => (
  <aside className="hidden w-[340px] shrink-0 overflow-y-auto border-l border-ivory/10 bg-room-2 px-6 pb-16 pt-6 [mask-image:linear-gradient(to_bottom,black_calc(100%-56px),transparent)] lg:block" aria-label="Coach">
    <CoachBody {...props} />
  </aside>
);

/** Phone and tablet: a one-line note above the action bar that opens into a sheet. */
export const CoachSheet: React.FC<Props> = (props) => {
  const [open, setOpen] = useState(false);
  const [move] = props.advice ? splitAdvice(props.advice.recommendation) : [props.waitingFor ?? 'Coach'];
  return (
    <div className="lg:hidden">
      {open && <div className="fixed inset-0 z-30 bg-black/50" onClick={() => setOpen(false)} aria-hidden="true" />}
      <div className="relative z-40 border-t border-ivory/10 bg-room-2">
        {open && (
          <div className="absolute inset-x-0 bottom-full max-h-[62dvh] animate-rise overflow-y-auto rounded-t-2xl border-t border-ivory/10 bg-room-2 px-4 pb-6 pt-5 shadow-lift">
            <CoachBody {...props} />
          </div>
        )}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex min-h-[48px] w-full items-center gap-3 px-4 text-left"
        >
          <span className="label shrink-0">Coach</span>
          <span className={`flex-1 truncate text-[14px] font-bold ${props.advice ? 'text-sage' : 'text-mute'}`}>{move}</span>
          <ChevronUp size={18} className={`shrink-0 text-mute transition-transform ${open ? '' : 'rotate-180'}`} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
