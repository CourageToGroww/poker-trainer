import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronLeft, Link2, MessageCircle, Pause, Play } from 'lucide-react';
import { HAND_CATEGORY_LABELS } from '../engine/handEvaluator';
import { BLINDS, Nickname, QUICK_REACTIONS, type LobbyTable, type QuickReaction } from '../protocol/messages';
import { ActionBar } from '../ui/ActionBar';
import { TableView } from '../ui/Table';
import { seatsForView, slotFor } from './adapt';
import { ApiError, tableInfo } from './api';
import { ReviewColumn, ReviewSheet, type ReviewSnapshot } from './HandReview';
import { errorText, loadNickname, saveNickname } from './identity';
import { lobbyRow } from './lobbyText';
import { describeLog } from './log';
import { buildReview } from './review';
import { useTable } from './useTable';

const money = (n: number) => `$${n.toLocaleString()}`;
const inviteLink = (id: string) => `${window.location.origin}${window.location.pathname}#/table/${id}`;

/** Ticks once a second while a turn is running, so the clock ring and text stay current. */
const useNow = (offset: number, running: boolean) => {
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    setNow(Date.now() + offset);
    if (!running) return;
    const t = window.setInterval(() => setNow(Date.now() + offset), 1000);
    return () => window.clearInterval(t);
  }, [offset, running]);
  return now;
};

export const MultiplayerTable: React.FC<{ tableId: string; onExit: () => void }> = ({ tableId, onExit }) => {
  const [nickname, setNickname] = useState(loadNickname);
  return nickname ? (
    <LiveTable tableId={tableId} nickname={nickname} onExit={onExit} onRename={() => setNickname('')} />
  ) : (
    <JoinGate tableId={tableId} onExit={onExit} onJoin={setNickname} />
  );
};

/** Opening an invite link without a nickname yet: show the table and ask for one. */
const JoinGate: React.FC<{ tableId: string; onExit: () => void; onJoin: (nickname: string) => void }> = ({ tableId, onExit, onJoin }) => {
  const [info, setInfo] = useState<LobbyTable | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState(false);
  const id = useId();

  useEffect(() => {
    tableInfo(tableId)
      .then(setInfo)
      .catch((e) => setProblem(e instanceof ApiError ? e.code : 'server-error'));
  }, [tableId]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Nickname.safeParse(name);
    if (!parsed.success) return setNameError(true);
    saveNickname(parsed.data);
    onJoin(parsed.data);
  };

  return (
    <div className="grid min-h-dvh place-items-center bg-room px-5 py-10 text-ivory">
      <div className="w-full max-w-[420px]">
        <button type="button" onClick={onExit} className="btn-ghost -ml-3 px-3">
          <ChevronLeft size={20} aria-hidden="true" /> Menu
        </button>
        {problem ? (
          <>
            <h1 className="mt-6 text-[32px] font-extrabold tracking-[-0.03em]">Table not found</h1>
            <p className="mt-3 text-[16px] leading-relaxed text-mute">{errorText(problem)}</p>
          </>
        ) : (
          <form onSubmit={submit}>
            <h1 className="mt-6 text-[32px] font-extrabold leading-tight tracking-[-0.03em]">
              {info?.host ? `Join ${lobbyRow(info).title}` : 'Join a table'}
            </h1>
            <p className="mt-3 text-[16px] leading-relaxed text-mute">
              {info
                ? `Blinds ${money(BLINDS[info.blinds].smallBlind)}/${money(BLINDS[info.blinds].bigBlind)}, ${info.players} of ${info.seats} seats taken. You start with ${money(BLINDS[info.blinds].bigBlind * 100)} in play money.`
                : 'Checking the table...'}
            </p>
            <label htmlFor={id} className="label mb-2 mt-8 block">
              Your nickname
            </label>
            <input
              id={id}
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={16}
              autoFocus
              autoComplete="nickname"
              placeholder="e.g. River Rat"
              aria-invalid={nameError}
              aria-describedby={`${id}-hint`}
              className={`min-h-[48px] w-full rounded-xl bg-room-2 px-4 text-[16px] font-bold ring-1 placeholder:font-semibold placeholder:text-faint focus:outline-none focus-visible:ring-2 ${
                nameError ? 'ring-clay' : 'ring-ivory/15 focus-visible:ring-sage'
              }`}
            />
            <p id={`${id}-hint`} className={`mt-2 text-[13px] ${nameError ? 'text-clay' : 'text-faint'}`}>
              {nameError ? 'Use 2 to 16 letters, numbers, spaces, dashes or underscores.' : 'Other players see this.'}
            </p>
            <button type="submit" className="btn-primary mt-6 w-full" disabled={!info}>
              Sit down
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

const LiveTable: React.FC<{ tableId: string; nickname: string; onExit: () => void; onRename: () => void }> = ({
  tableId,
  nickname,
  onExit,
  onRename,
}) => {
  const t = useTable(tableId, nickname);
  const view = t.view;
  const hand = view?.hand ?? null;
  const live = !!hand && !hand.over;
  const now = useNow(t.clockOffset, live);
  const { players, clock, winners } = useMemo(
    () => (view ? seatsForView(view, now) : { players: [], clock: null, winners: [] }),
    [view, now],
  );
  const me = view?.you ? view.seats[view.you.seat] : null;
  const legal = view?.you?.legal ?? null;
  const [copied, setCopied] = useState(false);
  const [reactOpen, setReactOpen] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);

  // Keep the review of the last finished Hand you played until the next one finishes.
  const [review, setReview] = useState<ReviewSnapshot | null>(null);
  useEffect(() => {
    if (!view?.hand?.over || !view.you || view.you.holeCards.length === 0) return;
    const number = view.hand.number;
    setReview((prev) => {
      if (prev?.number === number) return prev;
      const seat = view.seats[view.you!.seat];
      const putIn = view.hand!.log.filter((e) => e.seat === view.you!.seat).reduce((n, e) => n + e.added, 0);
      return {
        number,
        holeCards: view.you!.holeCards,
        board: view.hand!.board,
        net: (seat?.won ?? 0) - putIn,
        handName: seat?.category ? HAND_CATEGORY_LABELS[seat.category] : null,
        items: buildReview(view),
      };
    });
  }, [view]);

  const log = useMemo(() => (view ? describeLog(view) : []), [view]);

  if (t.status === 'ended' && t.ended === 'refused') {
    return (
      <Notice
        title="Could not sit down"
        text={errorText(t.error ?? 'server-error')}
        primary={t.error === 'nickname-taken' ? { label: 'Choose another nickname', onClick: onRename } : { label: 'Back to tables', onClick: onExit }}
        onExit={onExit}
      />
    );
  }
  if (t.status === 'ended' && t.ended !== 'left') {
    const text =
      t.ended === 'replaced'
        ? 'You opened this table in another tab or window. Keep playing there.'
        : t.ended === 'table-closed'
          ? 'This table has closed.'
          : 'You were disconnected from the table.';
    return <Notice title="You left the table" text={text} primary={{ label: 'Back to tables', onClick: onExit }} onExit={onExit} />;
  }

  const blinds = view ? `${money(view.config.smallBlind)}/${money(view.config.bigBlind)}` : '';
  const isMyTurn = !!legal;
  const inHand = !!me && me.dealtIn && !me.folded && live;
  const actor = live && hand!.toAct !== null ? view!.seats[hand!.toAct] : null;
  const secondsLeft = clock ? Math.max(0, Math.ceil((clock.totalMs - clock.elapsedMs) / 1000)) : null;
  const canPlay = view ? view.seats.filter((s) => s && s.status === 'active' && s.chips > 0).length : 0;

  const status = ((): string | undefined => {
    if (!view) return t.status === 'reconnecting' ? 'Reconnecting...' : 'Sitting down...';
    if (t.status === 'reconnecting') return 'Connection lost. Reconnecting...';
    if (me?.status === 'sitting-out') return 'You are sitting out. You keep your seat but are not dealt in.';
    if (me && me.chips === 0 && !inHand) return 'You are out of chips.';
    if (!hand) return canPlay >= 2 ? 'First hand starting...' : 'Waiting for another player to sit down.';
    if (hand.over) return 'Next hand starting...';
    if (!me?.dealtIn) return 'You will be dealt in next hand.';
    if (isMyTurn) return `Your turn: ${secondsLeft}s left.`;
    if (me.folded) return 'You folded. Watch how the hand plays out.';
    return actor ? `Waiting for ${actor.nickname}...` : undefined;
  })();

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteLink(tableId));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Copy this link and send it to a friend:', inviteLink(tableId));
    }
  };

  const leave = () => {
    t.send({ type: 'leave' });
    onExit();
  };

  const bubbles = view
    ? t.reactions.map((r) => ({
        key: r.key,
        slot: slotFor(r.seat, view.you?.seat ?? 0, view.seats.length),
        text: QUICK_REACTIONS[r.reaction],
      }))
    : [];

  const winnerText =
    hand?.over && winners.length > 0
      ? winners
          .map((w) => `${w.slot === 0 ? 'You win' : `${w.name} wins`} ${money(w.amount)}${w.hand ? ` with ${w.hand.toLowerCase()}` : ''}`)
          .join(' · ')
      : null;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-room text-ivory">
      <header className="flex min-h-[56px] items-center gap-1 border-b border-ivory/10 px-2 sm:gap-3 sm:px-4">
        <button type="button" onClick={() => (inHand ? setConfirmLeave(true) : leave())} className="btn-ghost px-3" aria-label="Leave table">
          <ChevronLeft size={20} aria-hidden="true" />
          <span className="hidden sm:inline">Leave</span>
        </button>
        <div className="min-w-0 flex-1 leading-tight">
          <div className="truncate text-[15px] font-extrabold">{hand ? `Hand ${hand.number}` : 'Table'}</div>
          <div className="truncate text-[12px] tabular-nums text-mute">
            Blinds {blinds}
            {view && <span className="hidden sm:inline"> · {view.seats.filter(Boolean).length} of {view.seats.length} seats</span>}
          </div>
        </div>

        <div className="relative">
          <button
            type="button"
            className="btn-ghost px-3"
            onClick={() => setReactOpen((v) => !v)}
            aria-expanded={reactOpen}
            aria-haspopup="menu"
            disabled={!view}
          >
            <MessageCircle size={18} aria-hidden="true" />
            <span className="hidden sm:inline">React</span>
          </button>
          {reactOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setReactOpen(false)} aria-hidden="true" />
              <div
                role="menu"
                className="absolute right-0 top-full z-50 mt-1 grid w-[200px] animate-rise gap-1 rounded-xl bg-room-3 p-1.5 shadow-lift ring-1 ring-ivory/10"
              >
                {(Object.keys(QUICK_REACTIONS) as QuickReaction[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    role="menuitem"
                    className="min-h-[44px] rounded-lg px-3 text-left text-[15px] font-bold hover:bg-ivory/10"
                    onClick={() => {
                      t.send({ type: 'react', reaction: r });
                      setReactOpen(false);
                    }}
                  >
                    {QUICK_REACTIONS[r]}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {me && (
          <button
            type="button"
            className="btn-ghost px-3"
            onClick={() => t.send({ type: me.status === 'sitting-out' ? 'sitIn' : 'sitOut' })}
            disabled={me.status === 'sitting-out' && me.chips === 0}
            aria-label={me.status === 'sitting-out' ? 'Sit back in' : 'Sit out'}
          >
            {me.status === 'sitting-out' ? <Play size={18} aria-hidden="true" /> : <Pause size={18} aria-hidden="true" />}
            <span className="hidden md:inline">{me.status === 'sitting-out' ? 'Sit in' : 'Sit out'}</span>
          </button>
        )}

        <button type="button" onClick={copyInvite} className="btn-quiet px-3 sm:px-4">
          {copied ? <Check size={18} aria-hidden="true" /> : <Link2 size={18} aria-hidden="true" />}
          <span className="hidden sm:inline">{copied ? 'Link copied' : 'Invite'}</span>
        </button>
      </header>

      <div className="flex min-h-0 flex-1">
        <main className="relative flex min-w-0 flex-1 items-center justify-center px-1 py-2 sm:px-6 sm:py-4">
          {(t.status === 'reconnecting' || t.error) && (
            <p
              className={`absolute left-1/2 top-3 z-40 -translate-x-1/2 animate-rise whitespace-nowrap rounded-full px-4 py-1.5 text-[13px] font-bold shadow-lift ${
                t.error ? 'bg-clay text-room' : 'bg-room-3 text-ivory ring-1 ring-ivory/15'
              }`}
              role="status"
            >
              {t.error ? errorText(t.error) : 'Reconnecting...'}
            </p>
          )}
          <div className="grid h-full w-full place-items-center [container-type:size]">
            {view ? (
              <TableView
                players={players}
                communityCards={hand?.board ?? []}
                pot={hand && !hand.over ? hand.pot : 0}
                street={hand?.street ?? 'preflop'}
                reveal={false}
                showNames
                centreNote={!hand ? (canPlay >= 2 ? 'First hand coming up' : 'Waiting for players') : undefined}
                clock={clock ? { ...clock, key: `${hand!.number}-${hand!.toAct}-${hand!.deadline}` } : null}
                bubbles={bubbles}
                overlay={
                  winnerText ? (
                    <div className="pointer-events-none absolute inset-x-0 top-[58%] z-30 flex justify-center px-4" aria-live="polite">
                      <p className="animate-rise rounded-2xl bg-room/95 px-5 py-3 text-center text-[15px] font-extrabold shadow-lift ring-1 ring-ivory/15 sm:text-[17px]">
                        {winnerText}
                      </p>
                    </div>
                  ) : null
                }
              />
            ) : (
              <p className="text-[15px] text-mute">{status}</p>
            )}
          </div>
        </main>
        <ReviewColumn review={review} log={log} status={status} />
      </div>

      <ReviewSheet review={review} log={log} status={status} />

      {me && me.chips === 0 && !inHand ? (
        <SeatBar text={`Out of chips. Rebuy for ${money(view!.config.buyIn)} in play money?`}>
          <button type="button" className="btn-primary" onClick={() => t.send({ type: 'rebuy' })}>
            Rebuy
          </button>
        </SeatBar>
      ) : me?.status === 'sitting-out' && !inHand ? (
        <SeatBar text="You are sitting out.">
          <button type="button" className="btn-primary" onClick={() => t.send({ type: 'sitIn' })}>
            Sit back in
          </button>
        </SeatBar>
      ) : (
        <ActionBar
          onFold={() => t.send({ type: 'act', action: { type: 'fold' } })}
          onCheck={() => t.send({ type: 'act', action: { type: 'check' } })}
          onCall={() => t.send({ type: 'act', action: { type: 'call' } })}
          onRaise={(to) => t.send({ type: 'act', action: { type: 'raise', to } })}
          callAmount={legal?.callAmount ?? 0}
          // While waiting, show the opening raise sizes rather than zero.
          minRaise={legal?.minRaiseTo ?? (view?.config.bigBlind ?? 2) * 2}
          maxRaise={legal?.maxRaiseTo ?? Math.max(me?.chips ?? 0, (view?.config.bigBlind ?? 2) * 2)}
          canCheck={legal?.canCheck ?? true}
          canRaise={legal?.canRaise ?? false}
          disabled={!isMyTurn || t.status !== 'live'}
          bigBlind={view?.config.bigBlind ?? 2}
          pot={hand?.pot ?? 0}
          waitingFor={status}
        />
      )}

      {confirmLeave && (
        <ConfirmLeave
          onCancel={() => setConfirmLeave(false)}
          onLeave={() => {
            setConfirmLeave(false);
            leave();
          }}
        />
      )}
    </div>
  );
};

const SeatBar: React.FC<{ text: string; children: React.ReactNode }> = ({ text, children }) => (
  <div className="border-t border-ivory/10 bg-room-2/95 px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 sm:px-6">
    <div className="mx-auto flex max-w-[1100px] flex-wrap items-center justify-between gap-3">
      <p className="text-[15px] font-bold">{text}</p>
      {children}
    </div>
  </div>
);

const ConfirmLeave: React.FC<{ onCancel: () => void; onLeave: () => void }> = ({ onCancel, onLeave }) => {
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCancel();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-labelledby="leave-title">
      <div className="w-full max-w-sm animate-rise rounded-2xl bg-room-2 p-7 shadow-lift ring-1 ring-ivory/10">
        <h2 id="leave-title" className="text-[24px] font-extrabold tracking-[-0.02em]">
          Leave in the middle of a hand?
        </h2>
        <p className="mt-2 text-[15px] leading-relaxed text-mute">Your cards are folded and your chips in the pot stay there.</p>
        <div className="mt-6 grid gap-2">
          <button ref={cancelRef} type="button" className="btn-primary" onClick={onCancel}>
            Keep playing
          </button>
          <button type="button" className="btn-quiet" onClick={onLeave}>
            Fold and leave
          </button>
        </div>
      </div>
    </div>
  );
};

const Notice: React.FC<{ title: string; text: string; primary: { label: string; onClick: () => void }; onExit: () => void }> = ({
  title,
  text,
  primary,
  onExit,
}) => (
  <div className="grid min-h-dvh place-items-center bg-room px-5 text-ivory">
    <div className="w-full max-w-[420px]">
      <h1 className="text-[32px] font-extrabold leading-tight tracking-[-0.03em]">{title}</h1>
      <p className="mt-3 text-[16px] leading-relaxed text-mute">{text}</p>
      <div className="mt-8 grid gap-2">
        <button type="button" className="btn-primary" onClick={primary.onClick}>
          {primary.label}
        </button>
        {primary.onClick !== onExit && (
          <button type="button" className="btn-ghost" onClick={onExit}>
            Back to tables
          </button>
        )}
      </div>
    </div>
  </div>
);
