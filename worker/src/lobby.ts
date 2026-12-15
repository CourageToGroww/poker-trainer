import { DurableObject } from 'cloudflare:workers';
import type { BlindsPreset, LobbyPlayer, LobbyTable } from '../../src/protocol/messages';
import { randomId } from './http';

/** The single Lobby instance is addressed by this name. */
export const LOBBY_NAME = 'lobby';

export const MAX_OPEN_TABLES = 50;
/** One Table per token, and per IP address, per this many milliseconds. */
export const CREATE_INTERVAL_MS = 60_000;

/**
 * A row that has shown no players for this long has no live Table behind it
 * (an empty Table closes itself after five minutes), so it is forgotten.
 */
export const ORPHAN_MS = 10 * 60_000;

export type CreateResult = { ok: true; id: string } | { ok: false; error: 'rate-limited' | 'too-many-tables' };

interface TableRow extends Record<string, SqlStorageValue> {
  id: string;
  blinds: string;
  seats: number;
  private: number;
  players: number;
  host: string | null;
  started: number;
  seated: string | null;
}

const parseSeated = (text: string | null): LobbyPlayer[] => {
  if (!text) return [];
  try {
    const data: unknown = JSON.parse(text);
    return Array.isArray(data) ? (data as LobbyPlayer[]) : [];
  } catch {
    return [];
  }
};

const toLobbyTable = (row: TableRow): LobbyTable => ({
  id: row.id,
  blinds: row.blinds as BlindsPreset,
  seats: row.seats,
  players: row.players,
  host: row.host,
  status: row.started ? 'playing' : 'waiting',
  seated: parseSeated(row.seated),
});

/** What a Table reports to the Lobby whenever it changes. */
export interface TableReport {
  players: number;
  host: string | null;
  playing: boolean;
  seated: LobbyPlayer[];
}

/** Knows every open Table: the public list, private Tables by id, and the create limits. */
export class Lobby extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      ctx.storage.sql.exec(
        `CREATE TABLE IF NOT EXISTS tables (
          id TEXT PRIMARY KEY,
          blinds TEXT NOT NULL,
          seats INTEGER NOT NULL,
          private INTEGER NOT NULL,
          players INTEGER NOT NULL DEFAULT 0,
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        )`,
      );
      ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS creates (key TEXT PRIMARY KEY, at INTEGER NOT NULL)');
      // Columns added after the first release; existing Lobbies gain them here.
      const columns = ctx.storage.sql.exec<{ name: string }>('PRAGMA table_info(tables)').toArray().map((c) => c.name);
      if (!columns.includes('host')) ctx.storage.sql.exec('ALTER TABLE tables ADD COLUMN host TEXT');
      if (!columns.includes('started')) {
        ctx.storage.sql.exec('ALTER TABLE tables ADD COLUMN started INTEGER NOT NULL DEFAULT 0');
      }
      if (!columns.includes('seated')) ctx.storage.sql.exec('ALTER TABLE tables ADD COLUMN seated TEXT');
    });
  }

  /**
   * Creates a Table if every key (hashed token, hashed IP) is outside its rate limit
   * and fewer than MAX_OPEN_TABLES are open.
   */
  async create(
    keys: string[],
    req: { blinds: BlindsPreset; seats: number; private: boolean; hostTokenHash: string },
  ): Promise<CreateResult> {
    const sql = this.ctx.storage.sql;
    const now = Date.now();
    sql.exec('DELETE FROM creates WHERE at <= ?', now - CREATE_INTERVAL_MS);
    this.forgetOrphans(now);
    for (const key of keys) {
      if (sql.exec('SELECT 1 FROM creates WHERE key = ?', key).toArray().length > 0) {
        return { ok: false, error: 'rate-limited' };
      }
    }
    const open = sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM tables').one().n;
    if (open >= MAX_OPEN_TABLES) return { ok: false, error: 'too-many-tables' };

    // Reserve the row and the rate-limit keys before awaiting the Table, so a
    // concurrent create sees them.
    const id = randomId();
    sql.exec(
      'INSERT INTO tables (id, blinds, seats, private, players, created_at, updated_at) VALUES (?, ?, ?, ?, 0, ?, ?)',
      id,
      req.blinds,
      req.seats,
      req.private ? 1 : 0,
      now,
      now,
    );
    for (const key of keys) sql.exec('INSERT OR REPLACE INTO creates (key, at) VALUES (?, ?)', key, now);

    try {
      const table = this.env.TABLE.get(this.env.TABLE.idFromName(id));
      await table.init({
        id,
        blinds: req.blinds,
        seats: req.seats,
        isPrivate: req.private,
        hostTokenHash: req.hostTokenHash,
      });
    } catch (err) {
      sql.exec('DELETE FROM tables WHERE id = ?', id);
      throw err;
    }
    return { ok: true, id };
  }

  list(): LobbyTable[] {
    this.forgetOrphans(Date.now());
    return this.ctx.storage.sql
      .exec<TableRow>('SELECT * FROM tables WHERE private = 0 ORDER BY created_at DESC LIMIT ?', MAX_OPEN_TABLES)
      .toArray()
      .map(toLobbyTable);
  }

  info(id: string): LobbyTable | null {
    const row = this.ctx.storage.sql.exec<TableRow>('SELECT * FROM tables WHERE id = ?', id).toArray()[0];
    return row ? toLobbyTable(row) : null;
  }

  update(id: string, report: TableReport): void {
    this.ctx.storage.sql.exec(
      'UPDATE tables SET players = ?, host = ?, started = ?, seated = ?, updated_at = ? WHERE id = ?',
      report.players,
      report.host,
      report.playing ? 1 : 0,
      JSON.stringify(report.seated),
      Date.now(),
      id,
    );
  }

  private forgetOrphans(now: number) {
    this.ctx.storage.sql.exec('DELETE FROM tables WHERE players = 0 AND updated_at <= ?', now - ORPHAN_MS);
  }

  remove(id: string): void {
    this.ctx.storage.sql.exec('DELETE FROM tables WHERE id = ?', id);
  }
}
