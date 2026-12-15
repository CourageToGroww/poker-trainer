/**
 * Messages between the Multiplayer client and the Table and Lobby servers.
 * Everything a client sends is parsed here before it reaches game logic.
 */
import * as z from 'zod';
import type { TableConfig, TableView } from '../engine/table';

/** Longest message a client may send, in characters. Real messages are well under 200. */
export const MAX_MESSAGE_BYTES = 1024;

export const ACTION_MS = 30_000;

export const BLINDS = {
  '1/2': { smallBlind: 1, bigBlind: 2 },
  '5/10': { smallBlind: 5, bigBlind: 10 },
  '25/50': { smallBlind: 25, bigBlind: 50 },
} as const;
export type BlindsPreset = keyof typeof BLINDS;

export const tableConfigFor = (blinds: BlindsPreset, seats: number): TableConfig => ({
  ...BLINDS[blinds],
  buyIn: BLINDS[blinds].bigBlind * 100,
  maxSeats: seats,
  actionMs: ACTION_MS,
});

export const Nickname = z
  .string()
  .trim()
  .min(2)
  .max(16)
  .regex(/^[A-Za-z0-9 _-]+$/)
  // One space between words, so "Al  ice" and "Al ice" count as the same name.
  .transform((name) => name.replace(/ {2,}/g, ' '));

/** A random secret the browser keeps; it proves who owns a seat. Never shown to other players. */
export const Token = z.string().regex(/^[A-Za-z0-9_-]{32,64}$/);

export const CreateTableRequest = z.strictObject({
  token: Token,
  blinds: z.enum(Object.keys(BLINDS) as [BlindsPreset, ...BlindsPreset[]]),
  seats: z.number().int().min(2).max(8),
  private: z.boolean(),
});
export type CreateTableRequest = z.infer<typeof CreateTableRequest>;

export const QUICK_REACTIONS = {
  'nice-hand': 'Nice hand',
  'good-luck': 'Good luck',
  thanks: 'Thanks',
  'well-played': 'Well played',
  unlucky: 'Unlucky',
  'good-game': 'Good game',
} as const;
export type QuickReaction = keyof typeof QUICK_REACTIONS;

const Action = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('fold') }),
  z.strictObject({ type: z.literal('check') }),
  z.strictObject({ type: z.literal('call') }),
  z.strictObject({ type: z.literal('raise'), to: z.number().int().positive().max(1_000_000_000) }),
]);

export const ClientMessage = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('join'), token: Token, nickname: Nickname }),
  z.strictObject({ type: z.literal('act'), action: Action }),
  z.strictObject({ type: z.literal('sitOut') }),
  z.strictObject({ type: z.literal('sitIn') }),
  z.strictObject({ type: z.literal('rebuy') }),
  z.strictObject({ type: z.literal('leave') }),
  /** Host only, while Waiting: deal the first Hand. */
  z.strictObject({ type: z.literal('start') }),
  /** Host only, while Waiting: remove the player in this seat. */
  z.strictObject({ type: z.literal('remove'), seat: z.number().int().min(0).max(7) }),
  z.strictObject({
    type: z.literal('react'),
    reaction: z.enum(Object.keys(QUICK_REACTIONS) as [QuickReaction, ...QuickReaction[]]),
  }),
]);
export type ClientMessage = z.infer<typeof ClientMessage>;

export type ParseResult = { ok: true; message: ClientMessage } | { ok: false; error: 'bad-message' };

export const parseClientMessage = (raw: string | ArrayBuffer): ParseResult => {
  if (typeof raw !== 'string' || raw.length > MAX_MESSAGE_BYTES) return { ok: false, error: 'bad-message' };
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'bad-message' };
  }
  const parsed = ClientMessage.safeParse(data);
  return parsed.success ? { ok: true, message: parsed.data } : { ok: false, error: 'bad-message' };
};

/** Error codes a server may send. Game-rule codes come from the Table engine. */
export type ServerErrorCode =
  | 'bad-message'
  | 'not-joined'
  | 'already-joined'
  | 'too-fast'
  | 'table-closed'
  | 'origin-not-allowed'
  /** The Host removed this player; they cannot rejoin this Table. */
  | 'removed'
  | import('../engine/table').TableError;

export type ServerMessage =
  | { type: 'welcome'; seat: number }
  | { type: 'state'; view: TableView; serverTime: number }
  | { type: 'reaction'; seat: number; reaction: QuickReaction }
  | { type: 'error'; code: ServerErrorCode }
  | {
      type: 'closed';
      reason: 'table-closed' | 'left' | 'replaced' | 'timed-out' | 'flooding' | 'removed' | 'never-started';
    };

export interface LobbyTable {
  id: string;
  blinds: BlindsPreset;
  seats: number;
  players: number;
  /** The Host's nickname, or null before anyone has sat down. */
  host: string | null;
  status: 'waiting' | 'playing';
}
