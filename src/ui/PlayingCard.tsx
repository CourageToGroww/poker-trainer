import React from 'react';
import type { Card, Suit } from '../engine/types';

const SUIT_PATHS: Record<Suit, string> = {
  hearts:
    'M12 21.2s-7.6-4.7-9.7-9.4C.8 8.2 3 4.4 6.6 4.4c2.1 0 3.9 1.1 5.4 3 1.5-1.9 3.3-3 5.4-3 3.6 0 5.8 3.8 4.3 7.4-2.1 4.7-9.7 9.4-9.7 9.4z',
  diamonds: 'M12 2.4 20.2 12 12 21.6 3.8 12z',
  clubs:
    'M12 2.8a4.3 4.3 0 0 0-4.1 5.8 4.3 4.3 0 1 0 2.5 7.6c.3-.2.6-.4.9-.7-.2 2.1-1 3.9-2.7 5.3h6.8c-1.7-1.4-2.5-3.2-2.7-5.3.3.3.6.5.9.7a4.3 4.3 0 1 0 2.5-7.6A4.3 4.3 0 0 0 12 2.8z',
  spades:
    'M12 2.4S3.9 8.6 3.9 13.4a4.3 4.3 0 0 0 7.2 3.1c-.2 1.9-1 3.5-2.5 4.8h6.8c-1.5-1.3-2.3-2.9-2.5-4.8a4.3 4.3 0 0 0 7.2-3.1C20.1 8.6 12 2.4 12 2.4z',
};

const SUIT_COLOR: Record<Suit, string> = {
  hearts: 'text-suit-hearts',
  diamonds: 'text-suit-diamonds',
  clubs: 'text-suit-clubs',
  spades: 'text-suit-spades',
};

export const SuitIcon: React.FC<{ suit: Suit; className?: string }> = ({ suit, className = '' }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="currentColor">
    <path d={SUIT_PATHS[suit]} />
  </svg>
);

const SUIT_NAME: Record<Suit, string> = { hearts: 'hearts', diamonds: 'diamonds', clubs: 'clubs', spades: 'spades' };

const BACK_PATTERN =
  'repeating-linear-gradient(45deg, rgba(236,231,220,0.16) 0 1px, transparent 1px 7px), repeating-linear-gradient(-45deg, rgba(236,231,220,0.16) 0 1px, transparent 1px 7px)';

export type CardSize = 'seat' | 'board' | 'hero' | 'show';

/** Width per size; height follows the 5:7 card ratio. */
const SIZE: Record<CardSize, string> = {
  seat: 'w-[clamp(24px,min(4.4vw,5.2vh),40px)]',
  board: 'w-[clamp(36px,min(7.4vw,8.6vh),66px)]',
  hero: 'w-[clamp(44px,min(10vw,11vh),76px)]',
  show: 'w-[clamp(64px,14vw,120px)]',
};

export const PlayingCard: React.FC<{
  card: Card;
  faceUp?: boolean;
  size?: CardSize;
  className?: string;
  style?: React.CSSProperties;
  /** Animate the card in from the dealer button (needs --dx/--dy and an animation delay in style). */
  dealt?: boolean;
}> = ({ card, faceUp = true, size = 'board', className = '', style, dealt = false }) => {
  const base = `${SIZE[size]} aspect-[5/7] shrink-0 rounded-[7%/5%] shadow-card select-none [container-type:inline-size]`;

  if (!faceUp) {
    return (
      <div
        className={`${base} relative overflow-hidden bg-felt-deep ring-1 ring-black/40 ${dealt ? 'animate-slide' : ''} ${className}`}
        style={style}
        role="img"
        aria-label="Face-down card"
      >
        <div
          className="absolute inset-[7%] rounded-[6%/4%] border border-ivory/35"
          style={{ backgroundImage: BACK_PATTERN }}
        />
      </div>
    );
  }

  const color = SUIT_COLOR[card.suit];
  const rank = card.rank;
  return (
    <div
      className={`${base} relative bg-[#FBF9F4] ring-1 ring-black/15 ${color} ${dealt ? 'animate-deal' : ''} ${className}`}
      style={style}
      role="img"
      aria-label={`${rank} of ${SUIT_NAME[card.suit]}`}
    >
      <div className="absolute left-[9%] top-[5%] flex flex-col items-center leading-none">
        <span className={`font-extrabold tracking-[-0.04em] ${rank === '10' ? 'text-[34cqw]' : 'text-[40cqw]'}`}>{rank}</span>
        <SuitIcon suit={card.suit} className="mt-[4cqw] w-[26cqw]" />
      </div>
      <SuitIcon suit={card.suit} className="absolute bottom-[8%] right-[9%] w-[46cqw] opacity-95" />
      {dealt && (
        <div
          className="absolute inset-0 animate-cover rounded-[inherit] bg-felt-deep"
          style={{ animationDelay: style?.animationDelay }}
          aria-hidden="true"
        >
          <div className="absolute inset-[7%] rounded-[6%/4%] border border-ivory/35" style={{ backgroundImage: BACK_PATTERN }} />
        </div>
      )}
    </div>
  );
};

export const EmptyCardSlot: React.FC<{ size?: CardSize }> = ({ size = 'board' }) => (
  <div className={`${SIZE[size]} aspect-[5/7] shrink-0 rounded-[7%/5%] border border-dashed border-ivory/15`} aria-hidden="true" />
);
