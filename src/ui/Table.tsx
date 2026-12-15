import React, { useEffect, useRef, useState } from 'react';
import type { Card, Player, Street } from '../engine/types';
import { EmptyCardSlot, PlayingCard } from './PlayingCard';
import { ChipStack } from './Chips';

const SEATS = 8;
const STREET_LABEL: Record<Street, string> = {
  preflop: 'Preflop',
  flop: 'Flop',
  turn: 'Turn',
  river: 'River',
  showdown: 'Showdown',
};

const useWide = () => {
  const query = '(min-width: 640px) and (min-aspect-ratio: 9/10)';
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = () => setWide(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return wide;
};

interface Pt {
  left: number;
  top: number;
}

/** A seat as the Table draws it. Multiplayer adds a name line and a status note. */
export interface SeatPlayer extends Player {
  note?: string;
}

/** Point on the table ellipse for a seat, in % of the table box. Seat 0 (you) sits at the bottom. */
const seatPoint = (seat: number, rx: number, ry: number = rx, shiftDeg = 0): Pt => {
  const angle = ((90 + seat * (360 / SEATS) + shiftDeg) * Math.PI) / 180;
  return { left: 50 + Math.cos(angle) * 50 * rx, top: 50 + Math.sin(angle) * 50 * ry };
};

/** Seat, bet and button geometry for the two table shapes. */
/** On a tall table the lower seats move up and the side seats move in, clear of your cards and the screen edge. */
const PORTRAIT_SHIFT = [0, 15, 0, -15, 0, 15, 0, -15];
const geometry = (wide: boolean) => ({
  seat: (seat: number) =>
    wide
      ? seatPoint(seat, seat === 0 ? 0.9 : 0.94)
      : seat === 0
        ? seatPoint(0, 0.9, 0.82)
        : seatPoint(seat, 0.66, 0.9, PORTRAIT_SHIFT[seat]),
  bet: (seat: number) => (wide ? seatPoint(seat, 0.6) : seatPoint(seat, 0.66, 0.9, PORTRAIT_SHIFT[seat])),
  button: (seat: number) => seatPoint(seat, 0.7, 0.7, wide ? -16 : seat === 0 ? -34 : -22),
});

/** How long a bot's ring takes to drain; matches the bots' think time (600 to 1100 ms). */
const BOT_CLOCK = '1.1s';

/** A real Action Clock: how long the turn lasts and how much has already gone. */
export interface ClockRing {
  totalMs: number;
  elapsedMs: number;
  /** Changes every turn so the ring restarts. */
  key: string;
}

const Seat: React.FC<{
  player: SeatPlayer;
  isUser: boolean;
  reveal: boolean;
  at: Pt;
  from: Pt | null;
  betBadge: boolean;
  showName: boolean;
  clock: ClockRing | null;
}> = ({ player, isUser, reveal, at, from, betBadge, showName, clock }) => {
  const out = player.isFolded && player.chips <= 0 && player.totalBetThisHand === 0;
  const showCards = player.cards.length > 0 && (!player.isFolded || isUser);
  const dealVars = (i: number) =>
    ({
      animationDelay: `${(player.position * 2 + i) * 45}ms`,
      '--dx': from ? from.left - at.left : 0,
      '--dy': from ? from.top - at.top : -4,
    }) as React.CSSProperties;

  return (
    <div
      className={`absolute z-20 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center transition-opacity duration-300 ${
        player.isFolded && !isUser ? 'opacity-40' : ''
      } ${out ? 'opacity-25' : ''}`}
      style={{ left: `${at.left}%`, top: `${at.top}%` }}
    >
      {showCards && (
        <div className={`flex ${isUser ? '-mb-3 gap-1' : '-mb-2 -space-x-2.5'}`}>
          {player.cards.map((card, i) => (
            <div key={`${card.rank}${card.suit}${i}`} className={isUser ? '' : i === 0 ? '-rotate-6' : 'rotate-6'}>
              <PlayingCard
                card={card}
                faceUp={isUser || reveal || !card.hidden}
                size={isUser ? 'hero' : 'seat'}
                dealt
                className={isUser && player.isFolded ? 'opacity-50' : ''}
                style={dealVars(i)}
              />
            </div>
          ))}
        </div>
      )}

      <div
        className={`relative z-10 flex items-center gap-1.5 rounded-full py-1 pl-1 pr-2.5 transition-colors sm:gap-2 sm:pr-3 ${
          player.isActive ? 'bg-ivory text-room shadow-lift' : 'bg-room/90 ring-1 ring-ivory/10'
        }`}
      >
        <span className="relative grid h-7 w-7 shrink-0 place-items-center sm:h-8 sm:w-8" aria-hidden="true">
          <span
            className={`grid h-full w-full place-items-center rounded-full font-extrabold tracking-[-0.03em] ${
              player.positionName.length > 3 ? 'text-[8.5px] sm:text-[9.5px]' : 'text-[10px] sm:text-[11px]'
            } ${
              isUser ? 'bg-sage text-room' : 'bg-room-4 text-ivory'
            }`}
          >
            {player.positionName}
          </span>
          {player.isActive && (
            <svg viewBox="0 0 36 36" className="pointer-events-none absolute -inset-[3px] -rotate-90">
              <circle cx="18" cy="18" r="16" fill="none" stroke="rgba(13,19,17,0.15)" strokeWidth="2.5" />
              <circle
                cx="18"
                cy="18"
                r="16"
                fill="none"
                stroke="#0D1311"
                strokeWidth="2.5"
                strokeLinecap="round"
                pathLength={100}
                strokeDasharray="100"
                key={clock?.key}
                className={clock || !isUser ? 'animate-clock' : ''}
                style={
                  (clock
                    ? { '--clock': `${clock.totalMs}ms`, animationDelay: `-${clock.elapsedMs}ms` }
                    : { '--clock': BOT_CLOCK }) as unknown as React.CSSProperties
                }
              />
            </svg>
          )}
        </span>
        <span className="flex flex-col leading-tight">
          {(isUser || showName) && (
            <span
              className={`max-w-[11ch] truncate text-[11px] font-semibold sm:text-[12px] ${player.isActive ? 'text-room/60' : 'text-mute'}`}
            >
              {isUser ? 'You' : player.name}
            </span>
          )}
          <span className="text-[12px] font-extrabold tabular-nums sm:text-[13px]">
            {player.chips > 0 ? `$${player.chips.toLocaleString()}` : player.isFolded ? 'Out' : 'All-in'}
          </span>
        </span>
        {player.isActive && (
          <span className="sr-only">{isUser ? 'Your turn' : `${showName ? player.name : player.positionName} is acting`}</span>
        )}
        {betBadge && player.currentBet > 0 && (
          <span className="absolute -bottom-3 left-1/2 -translate-x-1/2 animate-rise whitespace-nowrap rounded-full bg-felt-light px-1.5 text-[11px] font-bold tabular-nums text-ivory ring-1 ring-ivory/25">
            ${player.currentBet.toLocaleString()}
          </span>
        )}
      </div>
      {player.note && (
        <span className={`mt-1 rounded-full bg-room/80 px-2 text-[11px] font-semibold text-mute ${betBadge && player.currentBet > 0 ? 'mt-3' : ''}`}>
          {player.note}
        </span>
      )}
    </div>
  );
};

interface Glide {
  id: string;
  amount: number;
  from: Pt;
}

export interface SeatBubble {
  slot: number;
  text: string;
  key: string;
}

export const TableView: React.FC<{
  players: SeatPlayer[];
  communityCards: Card[];
  pot: number;
  street: Street;
  reveal: boolean;
  overlay?: React.ReactNode;
  /** Multiplayer: names on every seat. */
  showNames?: boolean;
  /** Multiplayer: the Action Clock of the seat in this slot. */
  clock?: (ClockRing & { slot: number }) | null;
  /** Multiplayer: Quick Reactions shown above seats. */
  bubbles?: SeatBubble[];
  /** Shown in place of the Street and pot when no Hand is being played. */
  centreNote?: string;
}> = ({ players, communityCards, pot, street, reveal, overlay, showNames = false, clock = null, bubbles = [], centreNote }) => {
  const wide = useWide();
  const geo = geometry(wide);
  const dealer = players.find((p) => p.isDealer);
  const buttonAt = dealer ? geo.button(dealer.position) : null;
  const bets = players.filter((p) => p.currentBet > 0);
  // Chips already in the middle from earlier Streets.
  const middle = pot - bets.reduce((sum, p) => sum + p.currentBet, 0);

  // When a Street ends, the bets in front of each seat glide into the pot.
  const lastBets = useRef<Glide[]>([]);
  const [gliding, setGliding] = useState<Glide[]>([]);
  useEffect(() => {
    const swept = lastBets.current;
    if (swept.length > 0) {
      setGliding(swept);
      const t = window.setTimeout(() => setGliding([]), 520);
      return () => window.clearTimeout(t);
    }
  }, [street]);
  useEffect(() => {
    lastBets.current = bets.map((p) => ({ id: p.id, amount: p.currentBet, from: geo.bet(p.position) }));
  });

  const centre = { left: 50, top: 50 };

  return (
    <div
      className={`relative mx-auto [container-type:size] ${
        wide ? 'aspect-[16/10] w-[min(100cqw,160cqh)]' : 'aspect-[10/14] w-[min(100cqw,71cqh)]'
      }`}
    >
      {/* Rail */}
      <div className="absolute inset-[6%] rounded-[50%] bg-rail shadow-lift ring-1 ring-rail-edge">
        <div className="absolute inset-[3px] rounded-[50%] border border-ivory/[0.16]" />
        {/* Felt, lit by one soft overhead pool */}
        <div
          className="absolute inset-[4.5%] rounded-[50%] shadow-[inset_0_2px_18px_rgba(0,0,0,0.55)]"
          style={{ background: 'radial-gradient(ellipse 70% 60% at 50% 42%, #2A5C47 0%, #1C4434 55%, #12301F 100%)' }}
        />
      </div>

      {/* Centre: pot and board */}
      <div className="absolute left-1/2 top-1/2 z-10 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-2 sm:gap-3">
        {centreNote ? (
          <p className="max-w-[24ch] text-balance text-center text-[15px] font-bold text-ivory/80 sm:text-[17px]">{centreNote}</p>
        ) : (
          <div className="flex items-baseline gap-2 text-ivory">
            <span className="text-[12px] font-semibold text-ivory/60">{STREET_LABEL[street]}</span>
            <span className="text-[15px] font-extrabold tabular-nums sm:text-[17px]">Pot ${pot.toLocaleString()}</span>
          </div>
        )}
        <div className="grid grid-cols-3 gap-1.5 sm:flex sm:gap-2">
          {communityCards.map((card, i) => (
            <PlayingCard
              key={`${card.rank}${card.suit}`}
              card={card}
              size="board"
              dealt
              style={
                {
                  animationDelay: `${i * 90}ms`,
                  '--dx': buttonAt ? buttonAt.left - 50 : 0,
                  '--dy': buttonAt ? buttonAt.top - 50 : -4,
                } as React.CSSProperties
              }
            />
          ))}
          {Array.from({ length: 5 - communityCards.length }).map((_, i) => (
            <EmptyCardSlot key={i} size="board" />
          ))}
        </div>
        {middle > 0 && bets.length > 0 && <ChipStack amount={middle} />}
      </div>

      {/* Bets in front of each seat */}
      {wide && bets.map((p) => {
        const at = geo.bet(p.position);
        return (
          <div key={p.id} className="absolute z-10 -translate-x-1/2 -translate-y-1/2 animate-rise" style={{ left: `${at.left}%`, top: `${at.top}%` }}>
            <ChipStack amount={p.currentBet} compact={!wide} />
          </div>
        );
      })}

      {/* Last Street's bets sliding into the pot */}
      {gliding.map((g) => (
        <div
          key={`glide-${g.id}`}
          className="pointer-events-none absolute z-10 animate-glide"
          style={
            {
              left: `${g.from.left}%`,
              top: `${g.from.top}%`,
              '--gx': centre.left - g.from.left,
              '--gy': centre.top - g.from.top + 8,
            } as React.CSSProperties
          }
          aria-hidden="true"
        >
          <ChipStack amount={g.amount} compact={!wide} />
        </div>
      ))}

      {/* Dealer button */}
      {buttonAt && (
        <div
          className="absolute z-10 grid h-6 w-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-ivory text-[11px] font-extrabold text-room shadow-card transition-all duration-500"
          style={{ left: `${buttonAt.left}%`, top: `${buttonAt.top}%` }}
          title="Dealer button"
        >
          D
        </div>
      )}

      {players.map((p) => (
        <Seat
          key={p.id}
          player={p}
          isUser={p.position === 0}
          reveal={reveal}
          at={geo.seat(p.position)}
          from={buttonAt}
          betBadge={!wide}
          showName={showNames}
          clock={clock && clock.slot === p.position ? clock : null}
        />
      ))}

      {bubbles.map((b) => {
        const at = geo.seat(b.slot);
        return (
          <div
            key={b.key}
            className="pointer-events-none absolute z-30 -translate-x-1/2 animate-rise whitespace-nowrap rounded-full bg-ivory px-3 py-1 text-[12px] font-bold text-room shadow-lift"
            style={{ left: `${at.left}%`, top: `calc(${at.top}% - ${b.slot === 0 ? 92 : 58}px)` }}
            role="status"
          >
            {b.text}
          </div>
        );
      })}

      {overlay}
    </div>
  );
};
