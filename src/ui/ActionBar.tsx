import React, { useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';

export const ActionBar: React.FC<{
  onFold: () => void;
  onCheck: () => void;
  onCall: () => void;
  onRaise: (amount: number) => void;
  callAmount: number;
  minRaise: number;
  maxRaise: number;
  canCheck: boolean;
  /** False when the rules allow only call or fold. */
  canRaise?: boolean;
  disabled: boolean;
  bigBlind: number;
  pot: number;
  waitingFor?: string;
}> = ({ onFold, onCheck, onCall, onRaise, callAmount, minRaise, maxRaise, canCheck, canRaise = true, disabled, bigBlind, pot, waitingFor }) => {
  const [raise, setRaise] = useState(minRaise);
  // On small screens the sizing controls open only after the first tap on Raise.
  const [sizing, setSizing] = useState(false);
  useEffect(() => setRaise(minRaise), [minRaise]);
  useEffect(() => {
    if (disabled) setSizing(false);
  }, [disabled]);

  const clamp = (n: number) => Math.min(Math.max(Math.round(n), Math.min(minRaise, maxRaise)), maxRaise);
  const presets = [
    { label: 'Min', amount: minRaise },
    { label: '½ pot', amount: pot / 2 },
    { label: 'Pot', amount: pot },
    { label: 'All-in', amount: maxRaise },
  ];
  const allIn = raise >= maxRaise;

  return (
    <div className="border-t border-ivory/10 bg-room-2/95 px-3 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 backdrop-blur sm:px-6">
      <div className="mx-auto flex max-w-[1100px] flex-col gap-3 lg:flex-row lg:items-center lg:gap-6">
        {/* Raise sizing */}
        <div className={`flex-col gap-2 lg:flex lg:w-[420px] ${sizing ? 'flex' : 'hidden'} ${disabled ? 'opacity-40' : ''}`}>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-mute hover:bg-ivory/5 hover:text-ivory disabled:opacity-40"
              onClick={() => setRaise(clamp(raise - bigBlind))}
              disabled={disabled}
              aria-label="Lower raise by one big blind"
            >
              <Minus size={18} />
            </button>
            <input
              type="range"
              min={Math.min(minRaise, maxRaise)}
              max={maxRaise}
              step={bigBlind}
              value={raise}
              onChange={(e) => setRaise(Number(e.target.value))}
              disabled={disabled}
              aria-label="Raise amount"
              className="h-11 w-full cursor-pointer accent-[#ECE7DC] disabled:cursor-not-allowed"
            />
            <button
              type="button"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-mute hover:bg-ivory/5 hover:text-ivory disabled:opacity-40"
              onClick={() => setRaise(clamp(raise + bigBlind))}
              disabled={disabled}
              aria-label="Raise by one more big blind"
            >
              <Plus size={18} />
            </button>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {presets.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setRaise(clamp(p.amount))}
                disabled={disabled}
                className="min-h-[36px] rounded-lg text-[13px] font-semibold text-mute ring-1 ring-ivory/10 hover:text-ivory hover:ring-ivory/30 disabled:pointer-events-none"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Decisions */}
        <div className="grid flex-1 grid-cols-3 gap-2">
          {sizing ? (
            <button type="button" className="btn-quiet lg:hidden" onClick={() => setSizing(false)}>
              Back
            </button>
          ) : null}
          <button type="button" className={`btn-quiet ${sizing ? 'hidden lg:inline-flex' : ''}`} onClick={onFold} disabled={disabled}>
            Fold
          </button>
          {canCheck ? (
            <button type="button" className="btn-primary" onClick={onCheck} disabled={disabled}>
              Check
            </button>
          ) : (
            <button type="button" className="btn-primary" onClick={onCall} disabled={disabled}>
              Call <span className="tabular-nums">${callAmount.toLocaleString()}</span>
            </button>
          )}
          <button
            type="button"
            className="btn border border-sage/60 text-sage hover:bg-sage hover:text-room"
            onClick={() => {
              const wide = window.matchMedia('(min-width: 1024px)').matches;
              if (!wide && !sizing) {
                setSizing(true);
                return;
              }
              onRaise(raise);
            }}
            disabled={disabled || !canRaise}
          >
            {allIn ? 'All-in' : canCheck ? 'Bet' : 'Raise'}{' '}
            <span className={`tabular-nums ${sizing ? '' : 'hidden lg:inline'}`}>${raise.toLocaleString()}</span>
          </button>
        </div>
      </div>
      {disabled && waitingFor && (
        <p className="mx-auto mt-2 max-w-[1100px] text-center text-[13px] text-mute lg:text-right" aria-live="polite">
          {waitingFor}
        </p>
      )}
    </div>
  );
};
