import React from 'react';

/** A small stack of chips with the amount beside it. */
export const ChipStack: React.FC<{ amount: number; className?: string; compact?: boolean }> = ({ amount, className = '', compact = false }) => {
  const discs = amount >= 1000 ? 3 : amount >= 200 ? 2 : 1;
  return (
    <div className={`flex items-center gap-1.5 ${className}`}>
      <div className={`relative h-[18px] w-[18px] ${compact ? 'hidden' : ''}`} aria-hidden="true">
        {Array.from({ length: discs }).map((_, i) => (
          <span
            key={i}
            className="absolute left-0 h-[18px] w-[18px] rounded-full border-2 border-dashed border-ivory bg-felt-light shadow-[0_1px_2px_rgba(0,0,0,0.6)] after:absolute after:inset-[3px] after:rounded-full after:bg-ivory/90"
            style={{ top: -i * 3 }}
          />
        ))}
      </div>
      <span className="rounded-full bg-room/80 px-2 py-0.5 text-[12px] font-bold tabular-nums text-ivory">
        ${amount.toLocaleString()}
      </span>
    </div>
  );
};
