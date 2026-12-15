import React, { useState } from 'react';
import { ArrowRight, Check, ChevronLeft, CircleCheck, Lightbulb } from 'lucide-react';
import type { ActionType } from '../engine/types';
import { INTERACTIVE_STAGES } from '../content/interactive';
import { EmptyCardSlot, PlayingCard } from './PlayingCard';

/** Seats in dealing order; the table is drawn with you at the bottom and the rest clockwise. */
const ORDER = ['BTN', 'SB', 'BB', 'UTG', 'UTG+1', 'MP', 'HJ', 'CO'] as const;

const STREET: Record<string, string> = { preflop: 'Preflop', flop: 'Flop', turn: 'Turn', river: 'River', showdown: 'Showdown' };

/** A sage ring that marks the part of the table the current step talks about. */
const spot = (on: boolean) => (on ? 'ring-2 ring-sage ring-offset-4 ring-offset-felt rounded-xl' : '');

export const InteractiveTutorial: React.FC<{ onExit: () => void }> = ({ onExit }) => {
  const [stageIndex, setStageIndex] = useState(0);
  const [stepIndex, setStepIndex] = useState(0);
  const [picked, setPicked] = useState<ActionType | null>(null);
  const [choosing, setChoosing] = useState(true);
  const [done, setDone] = useState<Set<string>>(new Set());

  const stage = INTERACTIVE_STAGES[stageIndex];
  const step = stage.steps[stepIndex];
  const hand = stage.setupHand;
  const waiting = Boolean(step.waitForAction) && !picked;
  const last = stepIndex === stage.steps.length - 1;
  const hl = step.highlightArea;

  const start = (i: number) => {
    setStageIndex(i);
    setStepIndex(0);
    setPicked(null);
    setChoosing(false);
  };

  const next = () => {
    setPicked(null);
    if (last) {
      setDone((prev) => new Set([...prev, stage.id]));
      if (stageIndex < INTERACTIVE_STAGES.length - 1) {
        setStageIndex(stageIndex + 1);
        setStepIndex(0);
      }
      setChoosing(true);
    } else {
      setStepIndex(stepIndex + 1);
    }
  };

  if (choosing) {
    return (
      <div className="min-h-dvh bg-room text-ivory">
        <header className="flex min-h-[56px] items-center border-b border-ivory/10 px-2 sm:px-4">
          <button type="button" onClick={onExit} className="btn-ghost px-3">
            <ChevronLeft size={20} aria-hidden="true" /> Menu
          </button>
        </header>
        <main className="mx-auto max-w-[760px] px-5 py-10 sm:px-8">
          <h1 className="text-[clamp(32px,5vw,48px)] font-extrabold leading-[1.02] tracking-[-0.03em]">Interactive Poker Tutorial</h1>
          <p className="mt-3 max-w-[56ch] text-[17px] leading-relaxed text-mute">
            Learn by playing! Each lesson puts you in a real poker situation with guidance.
          </p>

          <div className="mt-8 flex items-center gap-4">
            <div className="h-[3px] flex-1 rounded-full bg-ivory/10" aria-hidden="true">
              <div className="h-full rounded-full bg-sage transition-[width]" style={{ width: `${(done.size / INTERACTIVE_STAGES.length) * 100}%` }} />
            </div>
            <span className="text-[13px] font-semibold tabular-nums text-mute">
              {done.size} / {INTERACTIVE_STAGES.length} lessons completed
            </span>
          </div>
          {done.size === INTERACTIVE_STAGES.length && <p className="mt-2 text-[15px] font-bold text-sage">Tutorial Complete!</p>}

          <ol className="mt-6">
            {INTERACTIVE_STAGES.map((s, i) => (
              <li key={s.id} className="border-b border-ivory/10">
                <button type="button" onClick={() => start(i)} className="group flex min-h-[72px] w-full items-center gap-4 py-3 text-left">
                  <span
                    className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-[14px] font-extrabold tabular-nums ${
                      done.has(s.id) ? 'bg-sage text-room' : 'bg-room-3 text-ivory'
                    }`}
                  >
                    {done.has(s.id) ? <Check size={18} aria-label="Completed" /> : i + 1}
                  </span>
                  <span className="flex-1">
                    <span className="block text-[18px] font-bold">{s.title}</span>
                    <span className="block text-[14px] text-mute">{s.description}</span>
                  </span>
                  <ArrowRight size={20} aria-hidden="true" className="shrink-0 text-faint transition-transform group-hover:translate-x-1 group-hover:text-sage" />
                </button>
              </li>
            ))}
          </ol>
        </main>
      </div>
    );
  }

  const pairOrSuited =
    hand.playerCards[0].rank === hand.playerCards[1].rank
      ? `Pair of ${hand.playerCards[0].rank}s`
      : `${hand.playerCards[0].rank}${hand.playerCards[1].rank}${hand.playerCards[0].suit === hand.playerCards[1].suit ? ' suited' : ''}`;
  const correct = picked !== null && picked === step.correctAction;

  return (
    <div className="flex min-h-dvh flex-col bg-room text-ivory">
      <header className="flex min-h-[56px] items-center gap-2 border-b border-ivory/10 px-2 sm:px-4">
        <button type="button" onClick={() => setChoosing(true)} className="btn-ghost px-3">
          <ChevronLeft size={20} aria-hidden="true" />
          <span className="hidden sm:inline">All Lessons</span>
        </button>
        <div className="min-w-0 flex-1 leading-tight">
          <div className="truncate text-[15px] font-extrabold">{stage.title}</div>
          <div className="text-[12px] tabular-nums text-mute">
            Step {stepIndex + 1} of {stage.steps.length}
          </div>
        </div>
      </header>
      <div className="h-[2px] bg-ivory/10" aria-hidden="true">
        <div className="h-full bg-sage transition-[width] duration-300" style={{ width: `${((stepIndex + 1) / stage.steps.length) * 100}%` }} />
      </div>

      <div className="mx-auto grid w-full max-w-[1200px] flex-1 grid-cols-1 content-start items-start gap-6 px-4 py-6 sm:px-8 lg:grid-cols-[1.25fr_1fr] lg:content-center lg:items-center lg:gap-12">
        {/* The hand */}
        <div className="relative mx-auto aspect-[16/11] w-full max-w-[640px]">
          <div className="absolute inset-0 rounded-[50%] bg-rail shadow-lift ring-1 ring-rail-edge">
            <div
              className="absolute inset-[4.5%] rounded-[50%] shadow-[inset_0_2px_18px_rgba(0,0,0,0.55)]"
              style={{ background: 'radial-gradient(ellipse 70% 60% at 50% 42%, #2A5C47 0%, #1C4434 55%, #12301F 100%)' }}
            />
          </div>
          {/* The other seats, so position lessons show where everyone sits */}
          {ORDER.map((_, k) => {
            if (k === 0) return null;
            const me = Math.max(0, ORDER.indexOf(hand.position as (typeof ORDER)[number]));
            const name = ORDER[(me + k) % ORDER.length];
            const angle = ((90 + k * 45) * Math.PI) / 180;
            return (
              <div
                key={name}
                className={`absolute z-10 grid h-8 w-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-room text-[10px] font-extrabold ring-1 ${
                  hl === 'position' ? 'text-ivory ring-ivory/40' : 'text-ivory/60 ring-ivory/15'
                }`}
                style={{ left: `${50 + Math.cos(angle) * 48}%`, top: `${50 + Math.sin(angle) * 47}%` }}
              >
                {name}
              </div>
            );
          })}
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-[12%]">
            <div className={`flex items-baseline gap-2 px-2 py-1 ${spot(hl === 'pot' || hl === 'odds')}`}>
              <span className="text-[12px] font-semibold text-ivory/60">{STREET[hand.street] ?? hand.street}</span>
              <span className="text-[16px] font-extrabold tabular-nums">Pot ${hand.pot.toLocaleString()}</span>
              {hand.currentBet > 0 && <span className="text-[13px] tabular-nums text-ivory/70">· to call ${hand.currentBet.toLocaleString()}</span>}
            </div>
            <div className={`flex gap-1.5 p-1 sm:gap-2 ${spot(hl === 'community')}`}>
              {hand.communityCards.map((c, i) => (
                <PlayingCard key={i} card={c} size="board" dealt style={{ animationDelay: `${i * 70}ms` }} />
              ))}
              {Array.from({ length: 5 - hand.communityCards.length }).map((_, i) => (
                <EmptyCardSlot key={i} size="board" />
              ))}
            </div>
          </div>
          <div className="absolute bottom-[-6%] left-1/2 flex -translate-x-1/2 flex-col items-center">
            <div className={`flex gap-1.5 p-1 ${spot(hl === 'cards')}`}>
              {hand.playerCards.map((c, i) => (
                <PlayingCard key={i} card={c} size="hero" dealt style={{ animationDelay: `${i * 90}ms` }} />
              ))}
            </div>
            <div className={`-mt-2 flex items-center gap-2 rounded-full bg-room py-1 pl-1 pr-3 ring-1 ring-ivory/10 ${hl === 'position' ? 'ring-2 ring-sage' : ''}`}>
              <span className="grid h-8 w-8 place-items-center rounded-full bg-sage text-[11px] font-extrabold text-room">{hand.position}</span>
              <span className="text-[13px] font-semibold">Your Position</span>
            </div>
          </div>
        </div>

        {/* The coach */}
        <section className="flex flex-col gap-4 pt-6 lg:pt-0" aria-live="polite">
          <p className="text-[clamp(18px,2.2vw,21px)] font-semibold leading-snug">{step.message}</p>

          {(step.showHandStrength || step.showPotOdds) && (
            <dl className="border-t border-ivory/10">
              {step.showHandStrength && (
                <div className="flex items-baseline justify-between border-b border-ivory/10 py-2">
                  <dt className="text-[13px] text-mute">Hand Strength</dt>
                  <dd className="text-[15px] font-bold">{pairOrSuited}</dd>
                </div>
              )}
              {step.showPotOdds && (
                <div className="flex items-baseline justify-between gap-4 border-b border-ivory/10 py-2">
                  <dt className="text-[13px] text-mute">Pot Odds</dt>
                  <dd className="text-right text-[15px] font-bold tabular-nums">
                    ${hand.currentBet} to win ${hand.pot + hand.currentBet} ={' '}
                    {Math.round((hand.currentBet / (hand.pot + hand.currentBet * 2)) * 100)}% needed
                  </dd>
                </div>
              )}
            </dl>
          )}

          {waiting && (
            <div className={`grid grid-cols-3 gap-2 ${hl === 'actions' ? 'rounded-2xl p-1 ring-2 ring-sage' : ''}`}>
              <button type="button" className="btn-quiet" onClick={() => setPicked('fold')}>
                Fold
              </button>
              {hand.currentBet === 0 ? (
                <button type="button" className="btn-primary" onClick={() => setPicked('check')}>
                  Check
                </button>
              ) : (
                <button type="button" className="btn-primary" onClick={() => setPicked('call')}>
                  Call ${hand.currentBet}
                </button>
              )}
              <button type="button" className="btn border border-sage/60 text-sage hover:bg-sage hover:text-room" onClick={() => setPicked('raise')}>
                Raise
              </button>
            </div>
          )}

          {picked && (
            <div className="animate-rise rounded-xl bg-room-3 px-5 py-4">
              <p className={`flex items-center gap-2 text-[16px] font-extrabold ${correct ? 'text-sage' : 'text-clay'}`}>
                {correct ? <CircleCheck size={20} aria-hidden="true" /> : <Lightbulb size={20} aria-hidden="true" />}
                {correct ? 'Correct!' : `The optimal play was to ${step.correctAction}`}
              </p>
              {step.explanation && <p className="mt-1.5 text-[15px] leading-relaxed text-ivory/80">{step.explanation}</p>}
            </div>
          )}

          {!waiting && (
            <button type="button" className="btn-primary self-start" onClick={next}>
              {last ? 'Complete Lesson' : 'Continue'} <ArrowRight size={18} aria-hidden="true" />
            </button>
          )}
        </section>
      </div>
    </div>
  );
};
