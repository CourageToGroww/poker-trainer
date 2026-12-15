import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, Lock, Plus, RotateCw, X } from 'lucide-react';
import { BLINDS, Nickname, type BlindsPreset, type LobbyTable } from '../protocol/messages';
import { ApiError, createTable, listTables, SERVER_URL } from './api';
import { errorText, getToken, loadNickname, saveNickname } from './identity';
import { lobbyRow, visibleTables, type LobbySort, type StakesFilter } from './lobbyText';

const money = (n: number) => `$${n.toLocaleString()}`;
const PRESETS = Object.keys(BLINDS) as BlindsPreset[];
const SEAT_CHOICES = [2, 3, 4, 5, 6, 7, 8];
const REFRESH_MS = 10_000;

const stakes = (blinds: BlindsPreset) => {
  const { smallBlind, bigBlind } = BLINDS[blinds];
  return { label: `${money(smallBlind)}/${money(bigBlind)}`, buyIn: money(bigBlind * 100) };
};

type Panel = { kind: 'table'; id: string } | { kind: 'create' } | null;

export const Lobby: React.FC<{ onBack: () => void; onOpenTable: (id: string) => void }> = ({ onBack, onOpenTable }) => {
  const [nickname, setNickname] = useState(loadNickname);
  const [tables, setTables] = useState<LobbyTable[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [filter, setFilter] = useState<StakesFilter>('all');
  const [hideFull, setHideFull] = useState(false);
  const [sort, setSort] = useState<LobbySort>('default');
  const [panel, setPanel] = useState<Panel>(null);
  /** Phones show the panel as a sheet only after a tap; desktop always shows it. */
  const [sheetOpen, setSheetOpen] = useState(false);
  const [askName, setAskName] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const nameRefPhone = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => {
    try {
      setTables(await listTables());
      setListError(null);
    } catch (e) {
      setListError(e instanceof ApiError ? e.code : 'server-error');
    }
  }, []);

  useEffect(() => {
    if (!SERVER_URL) return;
    void refresh();
    const t = window.setInterval(refresh, REFRESH_MS);
    return () => window.clearInterval(t);
  }, [refresh]);

  const shown = useMemo(() => (tables ? visibleTables(tables, { stakes: filter, hideFull, sort }) : []), [tables, filter, hideFull, sort]);
  const selected = panel?.kind === 'table' ? (tables?.find((t) => t.id === panel.id) ?? null) : null;
  // Desktop: with nothing chosen, preview the first table in the list.
  const desktopPanel: Panel = panel ?? (shown[0] ? { kind: 'table', id: shown[0].id } : null);
  const desktopSelected = desktopPanel?.kind === 'table' ? (tables?.find((t) => t.id === desktopPanel.id) ?? null) : null;

  const needName = () => {
    if (nickname) return false;
    setAskName(true);
    setSheetOpen(false);
    // Focus whichever nickname field is on screen (header on wide screens, its own row on phones).
    window.setTimeout(() => [nameRef.current, nameRefPhone.current].find((el) => el?.offsetParent)?.focus(), 0);
    return true;
  };

  const join = (id: string) => {
    if (!needName()) onOpenTable(id);
  };

  // The side panel is always visible on wide screens; only narrower ones need the sheet.
  const openSheet = () => setSheetOpen(!window.matchMedia('(min-width: 1024px)').matches);

  const pick = (id: string) => {
    setPanel({ kind: 'table', id });
    openSheet();
  };

  const openCreate = () => {
    setPanel({ kind: 'create' });
    openSheet();
  };

  const totalPlayers = tables?.reduce((n, t) => n + t.players, 0) ?? 0;

  const panelContent = (p: Panel, table: LobbyTable | null) =>
    p?.kind === 'create' ? (
      <CreatePanel needName={needName} onCreated={onOpenTable} onClose={() => setPanel(null)} />
    ) : table ? (
      <TablePreview table={table} onJoin={() => join(table.id)} />
    ) : (
      <div className="grid h-full place-items-center p-8 text-center">
        <div>
          <p className="text-[16px] font-bold">Pick a table to see who is playing.</p>
          <button type="button" className="btn-quiet mt-4" onClick={openCreate}>
            <Plus size={18} aria-hidden="true" /> Create table
          </button>
        </div>
      </div>
    );

  const onNameSaved = (n: string) => {
    setNickname(n);
    setAskName(false);
  };

  return (
    <div className="flex h-dvh flex-col bg-room text-ivory">
      <header className="flex min-h-[56px] shrink-0 items-center gap-1 border-b border-ivory/10 px-2 sm:gap-3 sm:px-4">
        <button type="button" onClick={onBack} className="btn-ghost px-3" aria-label="Back to menu">
          <ChevronLeft size={20} aria-hidden="true" />
          <span className="hidden sm:inline">Menu</span>
        </button>
        <h1 className="min-w-0 flex-1 truncate text-[17px] font-extrabold tracking-[-0.01em]">Cash tables</h1>
        <NameControl nickname={nickname} inputRef={nameRef} forceOpen={askName} onSave={onNameSaved} className="hidden md:flex" />
        {SERVER_URL && (
          <button type="button" className="btn-primary min-h-[44px] px-4" onClick={openCreate}>
            <Plus size={18} aria-hidden="true" />
            <span>Create table</span>
          </button>
        )}
      </header>

      {!SERVER_URL ? (
        <p className="m-5 max-w-[56ch] rounded-xl bg-room-2 p-5 text-[15px] leading-relaxed text-mute ring-1 ring-ivory/10 sm:m-8">
          Multiplayer is not switched on for this copy of the trainer yet. Practice and the tutorials work as usual.
        </p>
      ) : (
        <>
          <NameControl
            nickname={nickname}
            inputRef={nameRefPhone}
            forceOpen={askName}
            onSave={onNameSaved}
            className="flex border-b border-ivory/10 px-4 py-2 md:hidden"
          />

          {/* Filters */}
          <div className="flex shrink-0 items-center gap-3 border-b border-ivory/10 px-2 sm:px-4">
            <div role="tablist" aria-label="Stakes" className="-mb-px flex min-w-0 flex-1 overflow-x-auto [scrollbar-width:none]">
              {(['all', ...PRESETS] as StakesFilter[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  role="tab"
                  aria-selected={filter === f}
                  onClick={() => setFilter(f)}
                  className={`min-h-[48px] shrink-0 whitespace-nowrap border-b-2 px-3 text-[14px] font-bold tabular-nums transition-colors sm:px-4 ${
                    filter === f ? 'border-ivory text-ivory' : 'border-transparent text-mute hover:text-ivory'
                  }`}
                >
                  {f === 'all' ? 'All stakes' : stakes(f).label}
                </button>
              ))}
            </div>
            <label className="hidden min-h-[44px] shrink-0 cursor-pointer items-center gap-2 text-[13px] font-semibold text-mute sm:flex">
              <input type="checkbox" checked={hideFull} onChange={(e) => setHideFull(e.target.checked)} className="h-4 w-4 accent-[#9BCDB4]" />
              Hide full
            </label>
            <button type="button" onClick={() => void refresh()} className="btn-ghost min-h-[44px] shrink-0 px-3" aria-label="Refresh tables">
              <RotateCw size={16} aria-hidden="true" />
            </button>
          </div>

          <div className="flex min-h-0 flex-1">
            <main className="flex min-w-0 flex-1 flex-col">
              <div className="min-h-0 flex-1 overflow-y-auto">
                {listError ? (
                  <p className="p-6 text-[15px] text-clay" role="alert">
                    {errorText(listError)}
                  </p>
                ) : tables === null ? (
                  <p className="p-6 text-[15px] text-mute">Looking for tables...</p>
                ) : shown.length === 0 ? (
                  <div className="p-6 sm:p-8">
                    <p className="text-[16px] font-bold">
                      {tables.length === 0 ? 'No open tables right now.' : 'No tables match these filters.'}
                    </p>
                    <p className="mt-1 text-[15px] text-mute">Create one and send the link to a friend.</p>
                    <button type="button" className="btn-quiet mt-5" onClick={openCreate}>
                      <Plus size={18} aria-hidden="true" /> Create table
                    </button>
                  </div>
                ) : (
                  <>
                    <TablesGrid
                      tables={shown}
                      selectedId={desktopSelected?.id ?? null}
                      sort={sort}
                      onSort={setSort}
                      onPick={pick}
                      onJoin={join}
                    />
                    <TablesList tables={shown} onPick={pick} />
                  </>
                )}
              </div>
              <footer className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-ivory/10 px-4 py-2.5 text-[13px] text-faint">
                <span className="tabular-nums">
                  {tables ? `${tables.length} ${tables.length === 1 ? 'table' : 'tables'} · ${totalPlayers} playing` : ' '}
                </span>
                <span className="flex items-center gap-1.5">
                  <Lock size={13} aria-hidden="true" /> Private tables are not listed. Open their link to join.
                </span>
              </footer>
            </main>

            <aside className="hidden w-[380px] shrink-0 border-l border-ivory/10 bg-room-2/60 lg:block xl:w-[420px]" aria-label="Table details">
              {panelContent(desktopPanel, desktopSelected)}
            </aside>
          </div>

          {sheetOpen && panel && (
            <Sheet onClose={() => setSheetOpen(false)} label={panel.kind === 'create' ? 'Create table' : 'Table details'}>
              {panelContent(panel, selected)}
            </Sheet>
          )}
        </>
      )}
    </div>
  );
};

/** "Playing as Jay · Change", or the nickname field when there is none yet. */
const NameControl: React.FC<{
  nickname: string;
  inputRef: React.RefObject<HTMLInputElement>;
  forceOpen: boolean;
  onSave: (nickname: string) => void;
  className: string;
}> = ({ nickname, inputRef, forceOpen, onSave, className }) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(nickname);
  const [error, setError] = useState(false);
  const id = useId();
  const open = editing || forceOpen || !nickname;

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Nickname.safeParse(draft);
    if (!parsed.success) return setError(true);
    saveNickname(parsed.data);
    setDraft(parsed.data);
    setError(false);
    setEditing(false);
    onSave(parsed.data);
  };

  if (!open) {
    return (
      <div className={`${className} items-center gap-2 text-[14px]`}>
        <span className="text-mute">Playing as</span>
        <span className="max-w-[16ch] truncate font-bold">{nickname}</span>
        <button type="button" className="btn-ghost min-h-[44px] px-2 text-[14px] text-sage hover:text-ivory" onClick={() => setEditing(true)}>
          Change
        </button>
      </div>
    );
  }
  const hint = error
    ? 'Use 2 to 16 letters, numbers, spaces, dashes or underscores.'
    : forceOpen
      ? 'Pick a nickname first. Other players see it.'
      : null;
  return (
    <form onSubmit={save} className={`${className} flex-wrap items-center gap-x-2 gap-y-1`}>
      <label htmlFor={id} className="shrink-0 text-[14px] text-mute">
        Nickname
      </label>
      <input
        id={id}
        ref={inputRef}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        maxLength={16}
        autoComplete="nickname"
        placeholder="e.g. River Rat"
        aria-invalid={error}
        aria-describedby={`${id}-hint`}
        className={`min-h-[44px] min-w-0 flex-1 rounded-lg bg-room-2 px-3 text-[16px] font-bold ring-1 placeholder:font-semibold placeholder:text-faint focus:outline-none focus-visible:ring-2 md:w-[180px] md:flex-none ${
          error || forceOpen ? 'ring-clay' : 'ring-ivory/15 focus-visible:ring-sage'
        }`}
      />
      <button type="submit" className="btn-quiet min-h-[44px] shrink-0 px-3 text-[14px]">
        Save
      </button>
      <span id={`${id}-hint`} className={`basis-full text-[12px] text-clay md:sr-only ${hint ? '' : 'hidden'}`} aria-live="polite">
        {hint}
      </span>
    </form>
  );
};

const SortHeader: React.FC<{
  label: string;
  column: 'stakes' | 'players';
  sort: LobbySort;
  onSort: (s: LobbySort) => void;
  className?: string;
}> = ({ label, column, sort, onSort, className = '' }) => {
  const dir = sort === `${column}-asc` ? 'asc' : sort === `${column}-desc` ? 'desc' : null;
  const next: LobbySort = dir === 'desc' ? `${column}-asc` : dir === 'asc' ? 'default' : `${column}-desc`;
  return (
    <th scope="col" aria-sort={dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : 'none'} className={className}>
      <button
        type="button"
        onClick={() => onSort(next)}
        className={`inline-flex min-h-[40px] items-center gap-1 font-semibold hover:text-ivory ${dir ? 'text-ivory' : ''}`}
      >
        {label}
        {dir === 'asc' && <ArrowUp size={13} aria-hidden="true" />}
        {dir === 'desc' && <ArrowDown size={13} aria-hidden="true" />}
      </button>
    </th>
  );
};

/** Seat dots: one per seat, filled when taken. */
const SeatPips: React.FC<{ players: number; seats: number }> = ({ players, seats }) => (
  <span className="flex gap-[3px]" aria-hidden="true">
    {Array.from({ length: seats }, (_, i) => (
      <span key={i} className={`h-[7px] w-[7px] rounded-full ${i < players ? 'bg-ivory/85' : 'ring-1 ring-inset ring-ivory/25'}`} />
    ))}
  </span>
);

const StatusTag: React.FC<{ table: LobbyTable }> = ({ table }) => {
  const full = table.players >= table.seats;
  const text = full ? 'Full' : table.status === 'playing' ? 'Playing' : table.players === 0 ? 'Empty' : 'Waiting';
  const tone = full ? 'text-faint' : table.status === 'playing' ? 'text-mute' : 'text-sage';
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 text-[13px] font-bold ${tone}`}>
      {text === 'Waiting' && <span className="h-1.5 w-1.5 rounded-full bg-sage" aria-hidden="true" />}
      {text}
    </span>
  );
};

/** Desktop: the classic dense table list. */
const TablesGrid: React.FC<{
  tables: LobbyTable[];
  selectedId: string | null;
  sort: LobbySort;
  onSort: (s: LobbySort) => void;
  onPick: (id: string) => void;
  onJoin: (id: string) => void;
}> = ({ tables, selectedId, sort, onSort, onPick, onJoin }) => (
  <table className="hidden w-full border-collapse text-left lg:table">
    <thead className="sticky top-0 z-10 bg-room text-[12px] text-mute">
      <tr className="border-b border-ivory/10">
        <th scope="col" className="py-0 pl-5 pr-3 font-semibold">
          Table
        </th>
        <SortHeader label="Stakes" column="stakes" sort={sort} onSort={onSort} className="px-3" />
        <th scope="col" className="px-3 font-semibold">
          Buy-in
        </th>
        <SortHeader label="Players" column="players" sort={sort} onSort={onSort} className="px-3" />
        <th scope="col" className="px-3 font-semibold">
          Status
        </th>
        <th scope="col" className="pr-5">
          <span className="sr-only">Join</span>
        </th>
      </tr>
    </thead>
    <tbody>
      {tables.map((t) => {
        const row = lobbyRow(t);
        const s = stakes(t.blinds);
        const isSelected = t.id === selectedId;
        return (
          <tr
            key={t.id}
            onClick={() => onPick(t.id)}
            onDoubleClick={() => !row.full && onJoin(t.id)}
            aria-selected={isSelected}
            className={`cursor-pointer border-b border-ivory/[0.06] text-[14px] transition-colors ${
              isSelected ? 'bg-ivory/[0.07]' : 'hover:bg-ivory/[0.035]'
            }`}
          >
            <td className="py-2.5 pl-5 pr-3">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onPick(t.id);
                }}
                className="block max-w-[28ch] truncate text-left font-bold focus-visible:underline focus-visible:outline-none"
                aria-label={`${row.title}, ${s.label}, ${t.players} of ${t.seats} seats. Show details`}
              >
                {row.title}
              </button>
            </td>
            <td className="px-3 font-bold tabular-nums">{s.label}</td>
            <td className="px-3 tabular-nums text-mute">{s.buyIn}</td>
            <td className="px-3">
              <span className="flex items-center gap-2.5">
                <span className="w-[3ch] font-bold tabular-nums">
                  {t.players}/{t.seats}
                </span>
                <SeatPips players={t.players} seats={t.seats} />
              </span>
            </td>
            <td className="px-3">
              <StatusTag table={t} />
            </td>
            <td className="pr-5 text-right">
              <button
                type="button"
                disabled={row.full}
                onClick={(e) => {
                  e.stopPropagation();
                  onJoin(t.id);
                }}
                className={`min-h-[36px] rounded-lg px-4 text-[13px] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                  isSelected ? 'bg-ivory text-room hover:bg-white' : 'text-mute ring-1 ring-ivory/20 hover:text-ivory hover:ring-ivory/45'
                }`}
              >
                {row.full ? 'Full' : 'Join'}
              </button>
            </td>
          </tr>
        );
      })}
    </tbody>
  </table>
);

/** Phones and tablets: two-line rows; a tap opens the details sheet. */
const TablesList: React.FC<{ tables: LobbyTable[]; onPick: (id: string) => void }> = ({ tables, onPick }) => (
  <ul className="lg:hidden">
    {tables.map((t) => {
      const row = lobbyRow(t);
      const s = stakes(t.blinds);
      return (
        <li key={t.id} className="border-b border-ivory/[0.06]">
          <button type="button" onClick={() => onPick(t.id)} className="flex min-h-[64px] w-full items-center gap-3 px-4 py-2.5 text-left active:bg-ivory/5">
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-3">
                <span className="truncate text-[15px] font-bold">{row.title}</span>
                <StatusTag table={t} />
              </span>
              <span className="mt-1 flex items-center justify-between gap-3 text-[13px] tabular-nums text-mute">
                <span className="truncate">
                  <span className="font-bold text-ivory">{s.label}</span> · {s.buyIn} buy-in
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className="font-bold text-ivory">
                    {t.players}/{t.seats}
                  </span>
                  <SeatPips players={t.players} seats={t.seats} />
                </span>
              </span>
            </span>
          </button>
        </li>
      );
    })}
  </ul>
);

/** Where seat `i` of `n` sits around the oval, in percent; seat 0 at the bottom, then clockwise. */
const seatSpot = (i: number, n: number) => {
  const a = Math.PI / 2 + (i * 2 * Math.PI) / n;
  return { left: `${50 + 41 * Math.cos(a)}%`, top: `${50 + 38 * Math.sin(a)}%` };
};

const TablePreview: React.FC<{ table: LobbyTable; onJoin: () => void }> = ({ table, onJoin }) => {
  const row = lobbyRow(table);
  const s = stakes(table.blinds);
  const bySeat = new Map(table.seated.map((p) => [p.seat, p]));
  return (
    <div className="flex h-full flex-col overflow-y-auto p-5 xl:p-6">
      <h2 className="truncate pr-10 text-[19px] font-extrabold tracking-[-0.01em] lg:pr-0">{row.title}</h2>
      <p className="mt-1 text-[14px] tabular-nums text-mute">
        No-limit Hold&rsquo;em · {s.label} · {s.buyIn} buy-in
      </p>

      <div className="relative mx-auto mt-5 aspect-[16/11] w-full max-w-[360px] shrink-0" aria-hidden="true">
        <div className="absolute inset-[16%_12%] rounded-[50%] bg-rail p-[5px] ring-1 ring-rail-edge">
          <div className="grid h-full w-full place-items-center rounded-[50%] bg-[radial-gradient(ellipse_at_center,#2A5C47_0%,#1C4434_55%,#12301F_100%)]">
            <span className="text-[12px] font-bold tabular-nums text-ivory/60">{s.label}</span>
          </div>
        </div>
        {Array.from({ length: table.seats }, (_, i) => {
          const p = bySeat.get(i);
          return (
            <div key={i} className="absolute -translate-x-1/2 -translate-y-1/2" style={seatSpot(i, table.seats)}>
              {p ? (
                <div className="flex items-center gap-1.5 rounded-full bg-room-3 py-1 pl-1 pr-2.5 shadow-lift ring-1 ring-ivory/15">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-sage-deep text-[10px] font-extrabold text-sage">
                    {p.nickname.slice(0, 2).toUpperCase()}
                  </span>
                  <span className="leading-tight">
                    <span className="block max-w-[9ch] truncate text-[11px] font-bold">{p.nickname}</span>
                    <span className="block text-[11px] tabular-nums text-mute">{money(p.chips)}</span>
                  </span>
                </div>
              ) : (
                <div className="grid h-8 w-8 place-items-center rounded-full border border-dashed border-ivory/25 text-[10px] font-semibold text-faint">
                  Open
                </div>
              )}
            </div>
          );
        })}
      </div>

      <table className="mt-5 w-full text-left text-[14px]">
        <caption className="sr-only">Players at this table</caption>
        <thead className="text-[12px] text-mute">
          <tr className="border-b border-ivory/10">
            <th scope="col" className="pb-2 font-semibold">
              Player
            </th>
            <th scope="col" className="pb-2 text-right font-semibold">
              Chips
            </th>
          </tr>
        </thead>
        <tbody>
          {table.seated.length === 0 ? (
            <tr>
              <td colSpan={2} className="py-3 text-mute">
                Nobody is seated yet.
              </td>
            </tr>
          ) : (
            table.seated.map((p) => (
              <tr key={p.seat} className="border-b border-ivory/[0.06]">
                <td className="py-2 font-bold">
                  {p.nickname}
                  {table.host === p.nickname && <span className="ml-2 text-[12px] font-semibold text-faint">Host</span>}
                </td>
                <td className="py-2 text-right font-bold tabular-nums">{money(p.chips)}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>

      <div className="mt-auto pt-6">
        <p className="mb-3 text-[13px] text-mute">
          {row.full
            ? 'This table is full.'
            : table.status === 'playing'
              ? 'A hand may be under way. You are dealt in on the next one.'
              : table.players === 0
                ? 'Sit down and the first hand deals when someone joins you.'
                : 'Waiting for an opponent. Sit down and the first hand deals.'}
        </p>
        <button type="button" className="btn-primary w-full" onClick={onJoin} disabled={row.full}>
          {row.full ? 'Table full' : `Join table · ${s.buyIn}`}
        </button>
      </div>
    </div>
  );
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

const CreatePanel: React.FC<{ needName: () => boolean; onCreated: (id: string) => void; onClose: () => void }> = ({
  needName,
  onCreated,
  onClose,
}) => {
  const [blinds, setBlinds] = useState<BlindsPreset>('1/2');
  const [seats, setSeats] = useState(6);
  const [isPrivate, setIsPrivate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (needName()) return;
    setCreating(true);
    setError(null);
    try {
      const { id } = await createTable({ token: getToken(), blinds, seats, private: isPrivate });
      onCreated(id);
    } catch (err) {
      setError(err instanceof ApiError ? err.code : 'server-error');
      setCreating(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex h-full flex-col gap-6 overflow-y-auto p-5 xl:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[19px] font-extrabold tracking-[-0.01em]">Create a table</h2>
          <p className="mt-1 text-[14px] text-mute">Play money. Cards deal as soon as a second player sits down.</p>
        </div>
        <button type="button" onClick={onClose} className="btn-ghost -mr-2 -mt-2 hidden min-h-[44px] px-3 lg:inline-flex" aria-label="Close">
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      <Choice legend="Blinds" options={PRESETS} value={blinds} onChange={setBlinds} render={(b) => stakes(b).label} />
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
          <span className="block text-[13px] text-mute">Hidden from the list. Only people with the link can join.</span>
        </span>
      </label>
      <div className="mt-auto">
        <button type="submit" className="btn-primary w-full" disabled={creating}>
          {creating ? 'Creating...' : `Create table · ${stakes(blinds).buyIn} buy-in`}
        </button>
        {error && (
          <p className="mt-2 text-[13px] text-clay" role="alert">
            {errorText(error)}
          </p>
        )}
      </div>
    </form>
  );
};

/** Bottom sheet for phones and tablets. */
const Sheet: React.FC<{ onClose: () => void; label: string; children: React.ReactNode }> = ({ onClose, label, children }) => {
  const closeRef = useRef<HTMLButtonElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close.current();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label={label}>
      <div className="absolute inset-0 bg-black/60" onClick={onClose} aria-hidden="true" />
      <div className="absolute inset-x-0 bottom-0 flex max-h-[88dvh] animate-rise flex-col rounded-t-2xl border-t border-ivory/10 bg-room-2 pb-[env(safe-area-inset-bottom)] shadow-lift">
        <button ref={closeRef} type="button" onClick={onClose} className="btn-ghost absolute right-2 top-2 z-10 min-h-[44px] px-3" aria-label="Close">
          <X size={18} aria-hidden="true" />
        </button>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
};
