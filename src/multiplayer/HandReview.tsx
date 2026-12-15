import React, { useState } from 'react';
import { Check, ChevronUp, Clock, Shuffle } from 'lucide-react';
import type { Card } from '../engine/types';
import { PlayingCard } from '../ui/PlayingCard';
import type { LogLine } from './log';
import type { ReviewItem } from './review';

/** A finished Hand you played, kept until the next one finishes. */
export interface ReviewSnapshot {
  number: number;
  holeCards: Card[];
  board: Card[];
  /** Chips won minus chips put in. */
  net: number;
  handName: string | null;
  items: ReviewItem[];
}

const STREET = { preflop: 'Preflop', flop: 'Flop', turn: 'Turn', river: 'River' } as const;
const VERB = { fold: 'folded', check: 'checked', call: 'called', raise: 'raised' } as const;
const money = (n: number) => `$${n.toLocaleString()}`;

/** "FOLD - UTG needs..." becomes the move and the reason. */
const splitCoach = (text: string): [string, string] => {
  const i = text.indexOf(' - ');
  return i === -1 ? [text, ''] : [text.slice(0, i), text.slice(i + 3)];
};

const Decision: React.FC<{ item: ReviewItem }> = ({ item }) => {
  const [move, reason] = splitCoach(item.coach);
  const what =
    item.action === 'raise' ? `raised to ${money(item.betTo)}` : item.action === 'call' ? `called ${money(item.amount)}` : VERB[item.action];
  return (
    <li className="border-t border-ivory/10 py-3 first:border-t-0 first:pt-0">
      <p className="text-[12px] font-bold text-ivory/80">
        {STREET[item.street]}
        <span className="font-semibold tabular-nums text-faint">
          {' '}· pot {money(item.pot)}
          {item.toCall > 0 && ` · ${money(item.toCall)} to call`}
        </span>
      </p>
      <p className="mt-1 text-[15px] font-bold">
        You {what}
        {item.auto && (
          <span className="ml-2 inline-flex items-center gap-1 text-[12px] font-semibold text-clay">
            <Clock size={13} aria-hidden="true" /> out of time
          </span>
        )}
      </p>
      <p className="mt-1.5 flex gap-2 text-[14px] leading-snug">
        {item.verdict === 'agree' ? (
          <Check size={16} className="mt-0.5 shrink-0 text-sage" aria-label="Same as the coach" />
        ) : (
          <Shuffle size={16} className="mt-0.5 shrink-0 text-mute" aria-label="The coach would play it differently" />
        )}
        <span className="text-mute">
          <span className="font-bold text-sage">Coach: {move}</span>
          {reason && <span>. {reason}</span>}
        </span>
      </p>
    </li>
  );
};

const ReviewBody: React.FC<{ review: ReviewSnapshot | null; log: LogLine[]; status?: string }> = ({ review, log, status }) => {
  const agreed = review ? review.items.filter((i) => i.verdict === 'agree').length : 0;
  return (
    <div className="flex flex-col gap-7">
      {status && <p className="text-[14px] leading-relaxed text-mute">{status}</p>}

      <section aria-labelledby="review-heading">
        <h2 id="review-heading" className="text-[17px] font-extrabold">
          {review ? `Hand ${review.number} review` : 'Hand review'}
        </h2>
        {!review ? (
          <p className="mt-2 text-[14px] leading-relaxed text-mute">
            After each hand you play, your decisions appear here next to what the coach would have done. There is no coaching
            during a hand, so everyone plays on their own.
          </p>
        ) : (
          <>
            <div className="mt-3 flex items-center gap-3">
              <div className="flex gap-1">
                {review.holeCards.map((c) => (
                  <PlayingCard key={`${c.rank}${c.suit}`} card={c} size="seat" />
                ))}
              </div>
              <div className="min-w-0 leading-tight">
                <p className={`text-[16px] font-extrabold tabular-nums ${review.net > 0 ? 'text-sage' : review.net < 0 ? 'text-ivory' : 'text-mute'}`}>
                  {review.net > 0 ? `Won ${money(review.net)}` : review.net < 0 ? `Lost ${money(-review.net)}` : 'Broke even'}
                </p>
                {review.handName && <p className="mt-0.5 text-[13px] text-mute">{review.handName}</p>}
              </div>
            </div>
            {review.items.length > 0 ? (
              <>
                <p className="mt-4 text-[13px] font-semibold text-mute">
                  {agreed} of {review.items.length} {review.items.length === 1 ? 'decision matches' : 'decisions match'} the coach
                </p>
                <ol className="mt-2">
                  {review.items.map((item, i) => (
                    <Decision key={i} item={item} />
                  ))}
                </ol>
              </>
            ) : (
              <p className="mt-3 text-[14px] text-mute">You did not have to act this hand.</p>
            )}
          </>
        )}
      </section>

      {log.length > 0 && (
        <section aria-labelledby="log-heading">
          <h2 id="log-heading" className="label mb-2">
            This hand
          </h2>
          <ol>
            {log.map((line, i) =>
              line.kind === 'street' ? (
                <li key={i} className="mt-3 border-b border-ivory/10 pb-1 text-[12px] font-bold text-ivory/80 first:mt-0">
                  {line.text}
                </li>
              ) : (
                <li key={i} className="py-1 text-[14px] leading-snug text-mute">
                  {line.text}
                </li>
              ),
            )}
          </ol>
        </section>
      )}
    </div>
  );
};

interface Props {
  review: ReviewSnapshot | null;
  log: LogLine[];
  status?: string;
}

/** Desktop: the review sits where Practice shows the coach. */
export const ReviewColumn: React.FC<Props> = (props) => (
  <aside
    className="hidden w-[340px] shrink-0 overflow-y-auto border-l border-ivory/10 bg-room-2 px-6 pb-16 pt-6 [mask-image:linear-gradient(to_bottom,black_calc(100%-56px),transparent)] lg:block"
    aria-label="Hand review"
  >
    <ReviewBody {...props} />
  </aside>
);

/** Phone and tablet: one line above the action bar that opens into a sheet. */
export const ReviewSheet: React.FC<Props> = (props) => {
  const [open, setOpen] = useState(false);
  const r = props.review;
  const summary = r
    ? `Hand ${r.number}: ${r.items.filter((i) => i.verdict === 'agree').length} of ${r.items.length} like the coach`
    : (props.status ?? 'Your hands are reviewed here');
  return (
    <div className="lg:hidden">
      {open && <div className="fixed inset-0 z-30 bg-black/50" onClick={() => setOpen(false)} aria-hidden="true" />}
      <div className="relative z-40 border-t border-ivory/10 bg-room-2">
        {open && (
          <div className="absolute inset-x-0 bottom-full max-h-[62dvh] animate-rise overflow-y-auto rounded-t-2xl border-t border-ivory/10 bg-room-2 px-4 pb-6 pt-5 shadow-lift">
            <ReviewBody {...props} />
          </div>
        )}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex min-h-[48px] w-full items-center gap-3 px-4 text-left"
        >
          <span className="label shrink-0">Review</span>
          <span className={`flex-1 truncate text-[14px] font-bold ${r ? 'text-sage' : 'text-mute'}`}>{summary}</span>
          <ChevronUp size={18} className={`shrink-0 text-mute transition-transform ${open ? '' : 'rotate-180'}`} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
