import { DurableObject } from 'cloudflare:workers';
import {
  act,
  claimHost,
  createTable,
  forceAction,
  isHandLive,
  rebuy,
  removeByHost,
  removePlayer,
  seatPlayer,
  setConnected,
  setSittingOut,
  startHand,
  startTable,
  viewFor,
  type Result,
  type TableState,
} from '../../src/engine/table';
import {
  parseClientMessage,
  tableConfigFor,
  type BlindsPreset,
  type ClientMessage,
  type ServerErrorCode,
  type ServerMessage,
} from '../../src/protocol/messages';
import { ipKey, sha256 } from './http';
import { LOBBY_NAME, type TableReport } from './lobby';

/** A disconnected player keeps their seat this long. */
export const SEAT_HOLD_MS = 5 * 60_000;
/** A Table with nobody seated closes after this long. */
export const EMPTY_CLOSE_MS = 5 * 60_000;
/** When it is a disconnected player's turn, the Table waits this long before acting for them. */
export const DISCONNECT_GRACE_MS = 10_000;
/** At most this many open connections per Table (8 seats plus reconnects and people deciding to join). */
export const MAX_SOCKETS = 24;
/** At most MSG_WINDOW_MAX messages per connection in each MSG_WINDOW_MS. */
const MSG_WINDOW_MS = 10_000;
const MSG_WINDOW_MAX = 30;
/** Minimum gap between two Quick Reactions from one player. */
export const REACTION_GAP_MS = 3_000;
/** A connection must join within this long or it is closed. */
export const JOIN_DEADLINE_MS = 10_000;
/** At most this many connections to one Table from one client address. */
export const MAX_SOCKETS_PER_IP = 4;
/** A player sitting out this long gives up the seat. */
export const SIT_OUT_MAX_MS = 10 * 60_000;
/** A started Table where no Hand has started for this long closes. */
export const IDLE_CLOSE_MS = 15 * 60_000;
/** A Table the Host never started closes this long after it opened. */
export const NEVER_STARTED_CLOSE_MS = 30 * 60_000;
/** Remember at most this many removed players per Table. */
const MAX_REMOVED = 100;

interface Meta {
  id: string;
  isPrivate: boolean;
  blinds: BlindsPreset;
  /** When the last player left, or null while someone is seated. */
  emptySince: number | null;
  /** When to deal the next Hand, or null. */
  nextHandAt: number | null;
  /** Seated count last sent to the Lobby. */
  reportedPlayers: number;
  /** What was last sent to the Lobby, as JSON, so unchanged reports are skipped. */
  reported?: string;
  /** When the last Hand started (or the Table opened). */
  lastHandAt: number;
  /** When the Table opened. */
  createdAt: number;
  /** Hashed token of the creator, who becomes Host on first joining; null once claimed. */
  hostClaim: string | null;
  /** Hashed tokens of players the Host removed; they cannot rejoin. */
  removed: string[];
}

interface PlayerRecord {
  tokenHash: string;
  disconnectedAt: number | null;
  /** When the player started sitting out, or null while playing. */
  sitOutSince: number | null;
  /** Sat out by the Table because they were disconnected; reconnecting sits them back in. */
  autoSatOut: boolean;
}

/** Per-connection state; kept on the WebSocket so it survives hibernation. */
interface Attachment {
  playerId: string | null;
  connectedAt: number;
  windowStart: number;
  windowCount: number;
  lastReaction: number;
}

const send = (ws: WebSocket, message: ServerMessage) => {
  try {
    ws.send(JSON.stringify(message));
  } catch {
    // The socket closed between checks; the close handler deals with it.
  }
};

const sendError = (ws: WebSocket, code: ServerErrorCode) => send(ws, { type: 'error', code });

const attachmentOf = (ws: WebSocket) => ws.deserializeAttachment() as Attachment | null;

/**
 * One Multiplayer Table. Holds the deck and all game state; clients only ever
 * see their own view of it. Time-based events (Action Clock, next Hand, freeing
 * a disconnected player's seat, closing an empty Table) run from one alarm.
 */
export class Table extends DurableObject<Env> {
  private meta: Meta | null = null;
  private game: TableState | null = null;
  private players: Record<string, PlayerRecord> = {};

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      const stored = await ctx.storage.get<Meta | TableState | Record<string, PlayerRecord>>(['meta', 'game', 'players']);
      this.meta = (stored.get('meta') as Meta | undefined) ?? null;
      this.game = (stored.get('game') as TableState | undefined) ?? null;
      this.players = (stored.get('players') as Record<string, PlayerRecord> | undefined) ?? {};
      upgradeStored(this.meta, this.game);
    });
  }

  private get handPauseMs() {
    const n = Number(this.env.HAND_PAUSE_MS);
    return Number.isFinite(n) && n >= 0 ? n : 4000;
  }

  /** Called once by the Lobby when it creates this Table. */
  async init(opts: {
    id: string;
    blinds: BlindsPreset;
    seats: number;
    isPrivate: boolean;
    hostTokenHash: string;
  }): Promise<void> {
    if (this.meta) throw new Error('Table already exists');
    const now = Date.now();
    this.meta = {
      id: opts.id,
      isPrivate: opts.isPrivate,
      blinds: opts.blinds,
      emptySince: now,
      nextHandAt: null,
      reportedPlayers: 0,
      lastHandAt: now,
      createdAt: now,
      hostClaim: opts.hostTokenHash,
      removed: [],
    };
    this.game = createTable(tableConfigFor(opts.blinds, opts.seats));
    this.players = {};
    await this.persist();
    await this.schedule();
  }

  async fetch(request: Request): Promise<Response> {
    if (!this.meta || !this.game) return new Response('Not found', { status: 404 });
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected WebSocket', { status: 426 });
    if (this.ctx.getWebSockets().length >= MAX_SOCKETS) return new Response('Table busy', { status: 503 });
    // Cloudflare always sets this in production; local development shares one bucket.
    const ipTag = `ip:${(await sha256(ipKey(request.headers.get('CF-Connecting-IP') ?? 'local'))).slice(0, 32)}`;
    if (this.ctx.getWebSockets(ipTag).length >= MAX_SOCKETS_PER_IP) {
      return new Response('Too many connections', { status: 429 });
    }

    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server, [ipTag]);
    const now = Date.now();
    const attachment: Attachment = { playerId: null, connectedAt: now, windowStart: now, windowCount: 0, lastReaction: 0 };
    server.serializeAttachment(attachment);
    await this.schedule();
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    if (!this.meta || !this.game) {
      send(ws, { type: 'closed', reason: 'table-closed' });
      ws.close(1000, 'Table closed');
      return;
    }
    const now = Date.now();
    const att = ws.deserializeAttachment() as Attachment;
    if (now - att.windowStart > MSG_WINDOW_MS) {
      att.windowStart = now;
      att.windowCount = 0;
    }
    att.windowCount += 1;
    ws.serializeAttachment(att);
    if (att.windowCount > MSG_WINDOW_MAX * 2) {
      send(ws, { type: 'closed', reason: 'flooding' });
      ws.close(1008, 'Too many messages');
      return;
    }
    if (att.windowCount > MSG_WINDOW_MAX) return sendError(ws, 'too-fast');

    const parsed = parseClientMessage(raw);
    if (!parsed.ok) return sendError(ws, 'bad-message');
    const message = parsed.message;

    if (message.type === 'join') return this.join(ws, att, message);

    const playerId = att.playerId;
    if (!playerId || !this.isSeated(playerId)) return sendError(ws, 'not-joined');
    return this.handle(ws, att, playerId, message, now);
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    await this.disconnected(ws);
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.disconnected(ws);
  }

  async alarm(): Promise<void> {
    if (!this.meta || !this.game) return;
    const now = Date.now();

    if (!this.game.started && now >= this.meta.createdAt + NEVER_STARTED_CLOSE_MS) {
      await this.close('never-started');
      return;
    }
    const idle = this.game.started && !isHandLive(this.game) && now >= this.meta.lastHandAt + IDLE_CLOSE_MS;
    if (idle || (this.meta.emptySince !== null && now >= this.meta.emptySince + EMPTY_CLOSE_MS)) {
      await this.close();
      return;
    }

    for (const ws of this.ctx.getWebSockets()) {
      const att = attachmentOf(ws);
      if (att && att.playerId === null && now >= att.connectedAt + JOIN_DEADLINE_MS) {
        send(ws, { type: 'closed', reason: 'timed-out' });
        ws.close(1000, 'Did not join in time');
      }
    }

    let game = this.game;
    try {
      for (const [playerId, record] of Object.entries(this.players)) {
        const gone = record.disconnectedAt !== null && now >= record.disconnectedAt + SEAT_HOLD_MS;
        const away = record.sitOutSince !== null && now >= record.sitOutSince + SIT_OUT_MAX_MS;
        if (gone || away) game = keep(game, removePlayer(game, playerId, now));
      }
      game = keep(game, forceAction(game, now));
      if (this.meta.nextHandAt !== null && now >= this.meta.nextHandAt) {
        this.meta.nextHandAt = null;
        // Nobody is dealt in while disconnected: they would only post blinds and be folded.
        for (const [playerId, record] of Object.entries(this.players)) {
          const seat = game.seats.find((x) => x?.playerId === playerId);
          if (record.disconnectedAt !== null && seat?.status === 'active') {
            game = keep(game, setSittingOut(game, playerId, true));
            record.autoSatOut = true;
          }
        }
        const started = startHand(game, { now });
        if (started.ok) {
          game = started.state;
          this.meta.lastHandAt = now;
        }
      }
    } catch (err) {
      // Never let a bad state stop the Table's clock: keep what was applied and carry on.
      console.error('Table alarm failed', err);
    }
    await this.commit(game, now);
  }

  /** Test hook: moves every stored time back by `ms`, as if that much time had passed. */
  async rewindForTest(ms: number): Promise<void> {
    if (!this.meta || !this.game) return;
    const back = (t: number | null) => (t === null ? null : t - ms);
    this.meta.emptySince = back(this.meta.emptySince);
    this.meta.nextHandAt = back(this.meta.nextHandAt);
    if (this.game.hand) this.game.hand.deadline = back(this.game.hand.deadline);
    this.meta.lastHandAt -= ms;
    this.meta.createdAt -= ms;
    for (const r of Object.values(this.players)) {
      r.disconnectedAt = back(r.disconnectedAt);
      r.sitOutSince = back(r.sitOutSince);
    }
    for (const ws of this.ctx.getWebSockets()) {
      const att = attachmentOf(ws);
      if (att) ws.serializeAttachment({ ...att, connectedAt: att.connectedAt - ms });
    }
    await this.persist();
    await this.schedule();
  }

  // -------------------------------------------------------------------------

  private isSeated(playerId: string) {
    return !!this.game?.seats.some((s) => s?.playerId === playerId);
  }

  private socketsFor(playerId: string, except?: WebSocket) {
    return this.ctx.getWebSockets().filter((w) => {
      if (w === except) return false;
      const a = w.deserializeAttachment() as Attachment | null;
      return a?.playerId === playerId;
    });
  }

  private async join(ws: WebSocket, att: Attachment, message: Extract<ClientMessage, { type: 'join' }>) {
    if (att.playerId && this.isSeated(att.playerId)) return sendError(ws, 'already-joined');
    const tokenHash = await sha256(message.token);
    if (!this.game || !this.meta) return sendError(ws, 'table-closed');
    if (this.meta.removed.includes(tokenHash)) return sendError(ws, 'removed');
    // Another join on this connection may have finished while hashing.
    const fresh = attachmentOf(ws);
    if (fresh?.playerId && this.isSeated(fresh.playerId)) return sendError(ws, 'already-joined');
    const now = Date.now();

    let playerId = Object.entries(this.players).find(([, r]) => r.tokenHash === tokenHash)?.[0];
    let game = this.game;
    if (playerId && this.isSeated(playerId)) {
      // Reconnecting: this connection replaces any other for the same seat.
      for (const old of this.socketsFor(playerId, ws)) {
        old.serializeAttachment({ ...(old.deserializeAttachment() as Attachment), playerId: null });
        send(old, { type: 'closed', reason: 'replaced' });
        old.close(4000, 'Replaced by a newer connection');
      }
      game = keep(game, setConnected(game, playerId, true));
      const record = this.players[playerId];
      record.disconnectedAt = null;
      if (record.autoSatOut) {
        game = keep(game, setSittingOut(game, playerId, false));
        record.autoSatOut = false;
      }
    } else {
      playerId = crypto.randomUUID();
      const seated = seatPlayer(game, { playerId, nickname: message.nickname });
      if (!seated.ok) return sendError(ws, seated.error);
      game = seated.state;
      this.players[playerId] = { tokenHash, disconnectedAt: null, sitOutSince: null, autoSatOut: false };
    }
    if (this.meta.hostClaim === tokenHash) {
      game = keep(game, claimHost(game, playerId));
      this.meta.hostClaim = null;
    }

    att.playerId = playerId;
    ws.serializeAttachment(att);
    send(ws, { type: 'welcome', seat: game.seats.findIndex((s) => s?.playerId === playerId) });
    await this.commit(game, now);
  }

  private async handle(ws: WebSocket, att: Attachment, playerId: string, message: ClientMessage, now: number) {
    const game = this.game!;
    let result: Result;
    switch (message.type) {
      case 'act':
        result = act(game, playerId, message.action, now);
        break;
      case 'sitOut':
        result = setSittingOut(game, playerId, true);
        break;
      case 'sitIn':
        result = setSittingOut(game, playerId, false);
        break;
      case 'rebuy':
        result = rebuy(game, playerId);
        break;
      case 'start':
        result = startTable(game, playerId);
        if (result.ok) this.meta!.lastHandAt = now;
        break;
      case 'remove': {
        const target = game.seats[message.seat];
        result = removeByHost(game, playerId, message.seat, now);
        if (result.ok && target) {
          const record = this.players[target.playerId];
          if (record) this.meta!.removed = [...this.meta!.removed, record.tokenHash].slice(-MAX_REMOVED);
          for (const sock of this.socketsFor(target.playerId)) {
            sock.serializeAttachment({ ...(sock.deserializeAttachment() as Attachment), playerId: null });
            send(sock, { type: 'closed', reason: 'removed' });
            sock.close(1000, 'Removed by the host');
          }
        }
        break;
      }
      case 'leave':
        result = removePlayer(game, playerId, now);
        if (result.ok) {
          delete this.players[playerId];
          att.playerId = null;
          ws.serializeAttachment(att);
          send(ws, { type: 'closed', reason: 'left' });
          ws.close(1000, 'Left the table');
        }
        break;
      case 'react': {
        if (now - att.lastReaction < REACTION_GAP_MS) return sendError(ws, 'too-fast');
        att.lastReaction = now;
        ws.serializeAttachment(att);
        const seat = game.seats.findIndex((s) => s?.playerId === playerId);
        this.broadcast({ type: 'reaction', seat, reaction: message.reaction });
        return;
      }
      case 'join':
        return;
    }
    if (!result.ok) return sendError(ws, result.error);
    await this.commit(result.state, now);
  }

  private async disconnected(ws: WebSocket) {
    const att = ws.deserializeAttachment() as Attachment | null;
    const playerId = att?.playerId;
    if (!playerId || !this.game || !this.isSeated(playerId)) return;
    if (this.socketsFor(playerId, ws).length > 0) return;
    const now = Date.now();
    this.players[playerId].disconnectedAt = now;
    await this.commit(keep(this.game, setConnected(this.game, playerId, false)), now);
  }

  /** Saves a new game state, works out what happens next, and tells everyone. */
  private async commit(next: TableState, now: number) {
    const meta = this.meta!;
    let game = next;

    // It is a disconnected player's turn and their grace period is over: act for them.
    for (let guard = 0; guard < 16; guard++) {
      const toAct = game.hand && !game.hand.result ? game.hand.toAct : null;
      const seat = toAct !== null ? game.seats[toAct] : null;
      const record = seat ? this.players[seat.playerId] : undefined;
      if (!record || record.disconnectedAt === null || now < record.disconnectedAt + DISCONNECT_GRACE_MS) break;
      const forced = forceAction(game, now, { sitOut: true });
      if (!forced.ok) break;
      game = forced.state;
      record.autoSatOut = true;
    }

    // Forget players who no longer have a seat; note who is sitting out.
    for (const [id, record] of Object.entries(this.players)) {
      const seat = game.seats.find((s) => s?.playerId === id);
      if (!seat) delete this.players[id];
      else record.sitOutSince = seat.status === 'sitting-out' ? (record.sitOutSince ?? now) : null;
    }

    const seated = game.seats.filter(Boolean).length;
    const canPlay = game.seats.filter((s) => s && s.status === 'active' && s.chips > 0).length;
    if (!game.started || isHandLive(game) || canPlay < 2) meta.nextHandAt = null;
    else meta.nextHandAt ??= now + this.handPauseMs;
    meta.emptySince = seated === 0 ? (meta.emptySince ?? now) : null;

    this.game = game;
    await this.persist();
    this.broadcastState();
    await this.schedule();

    // Last, and allowed to fail: a later commit retries.
    const hostSeat = game.host ? game.seats.find((s) => s?.playerId === game.host) : undefined;
    const report: TableReport = { players: seated, host: hostSeat?.nickname ?? null, started: game.started };
    const reportKey = JSON.stringify(report);
    if (reportKey !== meta.reported) {
      try {
        await this.lobby().update(meta.id, report);
        meta.reportedPlayers = seated;
        meta.reported = reportKey;
        await this.ctx.storage.put('meta', meta);
      } catch (err) {
        console.error('Lobby update failed', err);
      }
    }
  }

  private lobby() {
    return this.env.LOBBY.get(this.env.LOBBY.idFromName(LOBBY_NAME));
  }

  private broadcastState() {
    const game = this.game!;
    const serverTime = Date.now();
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as Attachment | null;
      if (!att?.playerId || !this.isSeated(att.playerId)) continue;
      send(ws, { type: 'state', view: viewFor(game, att.playerId), serverTime });
    }
  }

  private broadcast(message: ServerMessage) {
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as Attachment | null;
      if (att?.playerId && this.isSeated(att.playerId)) send(ws, message);
    }
  }

  private async persist() {
    await this.ctx.storage.put({ meta: this.meta, game: this.game, players: this.players });
  }

  /** Sets the alarm for the earliest thing that will need doing. */
  private async schedule() {
    const meta = this.meta!;
    const game = this.game!;
    const times: number[] = [];
    if (game.hand && !game.hand.result && game.hand.deadline !== null) times.push(game.hand.deadline);
    const toAct = game.hand && !game.hand.result ? game.hand.toAct : null;
    const actor = toAct !== null ? game.seats[toAct] : null;
    const actorRecord = actor ? this.players[actor.playerId] : undefined;
    if (actorRecord?.disconnectedAt != null) times.push(actorRecord.disconnectedAt + DISCONNECT_GRACE_MS);
    if (meta.nextHandAt !== null) times.push(meta.nextHandAt);
    if (meta.emptySince !== null) times.push(meta.emptySince + EMPTY_CLOSE_MS);
    for (const r of Object.values(this.players)) {
      if (r.disconnectedAt !== null) times.push(r.disconnectedAt + SEAT_HOLD_MS);
      if (r.sitOutSince !== null) times.push(r.sitOutSince + SIT_OUT_MAX_MS);
    }
    if (!game.started) times.push(meta.createdAt + NEVER_STARTED_CLOSE_MS);
    else if (!(game.hand && !game.hand.result)) times.push(meta.lastHandAt + IDLE_CLOSE_MS);
    for (const ws of this.ctx.getWebSockets()) {
      const att = attachmentOf(ws);
      if (att && att.playerId === null) times.push(att.connectedAt + JOIN_DEADLINE_MS);
    }

    if (times.length === 0) await this.ctx.storage.deleteAlarm();
    else await this.ctx.storage.setAlarm(Math.min(...times));
  }

  private async close(reason: 'table-closed' | 'never-started' = 'table-closed') {
    const id = this.meta!.id;
    for (const ws of this.ctx.getWebSockets()) {
      send(ws, { type: 'closed', reason });
      ws.close(1000, 'Table closed');
    }
    this.meta = null;
    this.game = null;
    this.players = {};
    try {
      await this.lobby().remove(id);
    } catch (err) {
      // The Lobby forgets rows with no players on its own (ORPHAN_MS).
      console.error('Lobby remove failed', err);
    }
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }
}

/** Tables saved before hosting existed: treat them as already started, first-seated as Host. */
const upgradeStored = (meta: Meta | null, game: TableState | null) => {
  if (meta) {
    meta.createdAt ??= meta.lastHandAt;
    meta.hostClaim ??= null;
    meta.removed ??= [];
  }
  if (game && game.started === undefined) {
    game.started = true;
    game.joinOrder = game.seats.flatMap((s) => (s ? [s.playerId] : []));
    game.host = game.joinOrder[0] ?? null;
  }
};

/** The new state when the engine accepted the change, otherwise the old one. */
const keep = (game: TableState, result: Result): TableState => (result.ok ? result.state : game);
