import React, { useCallback, useEffect, useId, useState } from 'react';
import { ArrowRight, ChevronLeft, Lock, RotateCw } from 'lucide-react';
import { BLINDS, Nickname, type BlindsPreset, type LobbyTable } from '../protocol/messages';
import { ApiError, createTable, listTables, SERVER_URL } from './api';
import { lobbyRow } from './lobbyText';
import { errorText, getToken, loadNickname, saveNickname } from './identity';

const money = (n: number) => `$${n.toLocaleString()}`;
const PRESETS = Object.keys(BLINDS) as BlindsPreset[];
const SEAT_CHOICES = [2, 3, 4, 5, 6, 7, 8];

const stakes = (blinds: BlindsPreset) => {
  const { smallBlind, bigBlind } = BLINDS[blinds];
  return { label: `${money(smallBlind)}/${money(bigBlind)}`, buyIn: money(bigBlind * 100) };
};

/** A row of choices that behaves as one radio group. */
function Choice<T extends string | number>({
  legend,
  options,
  value,
  onChange,
  render,
}: {
  legend: string;
  options: T[];
  value: T;
  onChange: (v: T) => void;
  render: (v: T) => React.ReactNode;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className="label mb-2">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label
            key={o}
            className={`flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl px-3 text-[15px] font-bold tabular-nums ring-1 transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-sage ${
              o === value ? 'bg-ivory/10 text-ivory ring-ivory/70' : 'text-mute ring-ivory/15 hover:text-ivory hover:ring-ivory/35'
            }`}
          >
            <input type="radio" name={name} className="sr-only" checked={o === value} onChange={() => onChange(o)} />
            {render(o)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export const Lobby: React.FC<{ onBack: () => void; onOpenTable: (id: string) => void }> = ({ onBack, onOpenTable }) => {
  const [nickname, setNickname] = useState(loadNickname);
  const [nicknameError, setNicknameError] = useState<string | null>(null);
  const [tables, setTables] = useState<LobbyTable[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [blinds, setBlinds] = useState<BlindsPreset>('1/2');
  const [seats, setSeats] = useState(6);
  const [isPrivate, setIsPrivate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const nicknameId = useId();

  const refresh = useCallback(async () => {
    try {
      setTables(await listTables());
      setListError(null);
    } catch (e) {
      setListError(e instanceof ApiError ? e.code : 'server-error');
    }
  }, []);

  useEffect(() => {
    void refresh();
    const t = window.setInterval(refresh, 10_000);
    return () => window.clearInterval(t);
  }, [refresh]);

  /** Checks and saves the nickname; returns false (and says why) when it cannot be used. */
  const confirmNickname = () => {
    const parsed = Nickname.safeParse(nickname);
    if (!parsed.success) {
      setNicknameError('Use 2 to 16 letters, numbers, spaces, dashes or underscores.');
      document.getElementById(nicknameId)?.focus();
      return false;
    }
    saveNickname(parsed.data);
    setNickname(parsed.data);
    setNicknameError(null);
    return true;
  };

  const join = (id: string) => {
    if (confirmNickname()) onOpenTable(id);
  };

  const start = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmNickname()) return;
    setCreating(true);
    setCreateError(null);
    try {
      const { id } = await createTable({ token: getToken(), blinds, seats, private: isPrivate });
      onOpenTable(id);
    } catch (err) {
      setCreateError(err instanceof ApiError ? err.code : 'server-error');
      setCreating(false);
    }
  };

  return (
    <div className="min-h-dvh bg-room text-ivory">
      <header className="flex min-h-[56px] items-center gap-2 border-b border-ivory/10 px-2 sm:gap-4 sm:px-4">
        <button type="button" onClick={onBack} className="btn-ghost px-3" aria-label="Back to menu">
          <ChevronLeft size={20} aria-hidden="true" />
          <span className="hidden sm:inline">Menu</span>
        </button>
        <div className="min-w-0 flex-1 truncate text-[15px] font-extrabold">Play with friends</div>
      </header>

      <main className="mx-auto max-w-[1040px] px-5 pb-16 pt-8 sm:px-8 sm:pt-12">
        <h1 className="text-[clamp(32px,5vw,48px)] font-extrabold leading-[1.02] tracking-[-0.03em]">Pick a table</h1>
        <p className="mt-3 max-w-[56ch] text-[16px] leading-relaxed text-mute">
          Play money only. Sit at an open table, or start one and send the link to friends. After each hand you get a review of
          your decisions next to the coach&rsquo;s.
        </p>

        {!SERVER_URL ? (
          <p className="mt-10 max-w-[56ch] rounded-xl bg-room-2 p-5 text-[15px] leading-relaxed text-mute ring-1 ring-ivory/10">
            Multiplayer is not switched on for this copy of the trainer yet. Practice and the tutorials work as usual.
          </p>
        ) : (
          <div className="mt-10 grid gap-12 lg:grid-cols-[360px_1fr] lg:gap-16">
            {/* You and a new table */}
            <div className="flex flex-col gap-10">
              <div>
                <label htmlFor={nicknameId} className="label mb-2 block">
                  Your nickname
                </label>
                <input
                  id={nicknameId}
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  onBlur={() => nickname && confirmNickname()}
                  maxLength={16}
                  autoComplete="nickname"
                  placeholder="e.g. River Rat"
                  aria-invalid={!!nicknameError}
                  aria-describedby={`${nicknameId}-hint`}
                  className={`min-h-[48px] w-full rounded-xl bg-room-2 px-4 text-[16px] font-bold text-ivory ring-1 placeholder:font-semibold placeholder:text-faint focus:outline-none focus-visible:ring-2 ${
                    nicknameError ? 'ring-clay' : 'ring-ivory/15 focus-visible:ring-sage'
                  }`}
                />
                <p id={`${nicknameId}-hint`} className={`mt-2 text-[13px] ${nicknameError ? 'text-clay' : 'text-faint'}`}>
                  {nicknameError ?? 'Other players see this. No account needed.'}
                </p>
              </div>

              <form onSubmit={start} className="flex flex-col gap-6" aria-labelledby="start-heading">
                <h2 id="start-heading" className="text-[19px] font-extrabold">
                  Start a table
                </h2>
                <Choice
                  legend="Blinds"
                  options={PRESETS}
                  value={blinds}
                  onChange={setBlinds}
                  render={(b) => stakes(b).label}
                />
                <Choice legend="Seats" options={SEAT_CHOICES} value={seats} onChange={setSeats} render={(n) => n} />
                <label className="flex min-h-[44px] cursor-pointer items-start gap-3">
                  <input
                    type="checkbox"
                    checked={isPrivate}
                    onChange={(e) => setIsPrivate(e.target.checked)}
                    className="mt-1 h-5 w-5 shrink-0 accent-[#9BCDB4]"
                  />
                  <span>
                    <span className="block text-[15px] font-bold">Private table</span>
                    <span className="block text-[13px] text-mute">Hidden from this list. Only people with the link can join.</span>
                  </span>
                </label>
                <div>
                  <button type="submit" className="btn-primary w-full" disabled={creating}>
                    {creating ? 'Starting...' : `Start table · ${stakes(blinds).buyIn} buy-in`}
                  </button>
                  {createError && (
                    <p className="mt-2 text-[13px] text-clay" role="alert">
                      {errorText(createError)}
                    </p>
                  )}
                </div>
              </form>
            </div>

            {/* Open tables */}
            <section aria-labelledby="open-heading" className="lg:-mt-1">
              <div className="flex items-center justify-between gap-4 border-b border-ivory/10 pb-3">
                <h2 id="open-heading" className="text-[19px] font-extrabold">
                  Open tables
                </h2>
                <button type="button" onClick={() => void refresh()} className="btn-ghost min-h-[44px] px-3 text-[14px]">
                  <RotateCw size={16} aria-hidden="true" />
                  Refresh
                </button>
              </div>

              {listError ? (
                <p className="py-6 text-[15px] text-clay" role="alert">
                  {errorText(listError)}
                </p>
              ) : tables === null ? (
                <p className="py-6 text-[15px] text-mute">Looking for tables...</p>
              ) : tables.length === 0 ? (
                <div className="py-8">
                  <p className="text-[16px] font-bold">No open tables right now.</p>
                  <p className="mt-1 text-[15px] text-mute">Start one and send the link to a friend.</p>
                </div>
              ) : (
                <ul>
                  {tables.map((t) => {
                    const row = lobbyRow(t);
                    const full = row.full;
                    return (
                      <li key={t.id} className="border-b border-ivory/10">
                        <button
                          type="button"
                          disabled={full}
                          onClick={() => join(t.id)}
                          className="group flex min-h-[68px] w-full items-center gap-4 py-3 text-left disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <span className="flex-1">
                            <span className="block text-[18px] font-bold">{row.title}</span>
                            <span className="block text-[14px] tabular-nums text-mute">
                              <span className={t.status === 'waiting' ? 'font-bold text-sage' : ''}>{row.status}</span> · {row.detail}
                            </span>
                          </span>
                          <span className="text-[14px] font-bold text-mute group-hover:text-ivory group-disabled:text-faint">
                            {row.action}
                          </span>
                          {!full && (
                            <ArrowRight
                              size={20}
                              className="shrink-0 text-faint transition-transform duration-200 group-hover:translate-x-1 group-hover:text-sage"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
              <p className="mt-4 flex items-center gap-2 text-[13px] text-faint">
                <Lock size={14} aria-hidden="true" /> Private tables are not listed. Open their link to join.
              </p>
            </section>
          </div>
        )}
      </main>
    </div>
  );
};
