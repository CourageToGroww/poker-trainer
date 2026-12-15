/** REST calls to the Multiplayer server. */
import type { BlindsPreset, LobbyTable } from '../protocol/messages';

/**
 * Where the Multiplayer server lives. Set VITE_MULTIPLAYER_URL at build time;
 * in development it falls back to a local `wrangler dev`.
 */
export const SERVER_URL: string | null =
  (import.meta.env.VITE_MULTIPLAYER_URL as string | undefined) || (import.meta.env.DEV ? 'http://localhost:8787' : null);

export class ApiError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

const call = async <T>(path: string, init?: RequestInit): Promise<T> => {
  if (!SERVER_URL) throw new ApiError('offline');
  let res: Response;
  try {
    res = await fetch(`${SERVER_URL}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    });
  } catch {
    throw new ApiError('offline');
  }
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new ApiError(body.error ?? 'server-error');
  return body;
};

export const listTables = () => call<LobbyTable[]>('/api/tables');
export const tableInfo = (id: string) => call<LobbyTable>(`/api/tables/${encodeURIComponent(id)}`);
export const createTable = (req: { token: string; blinds: BlindsPreset; seats: number; private: boolean }) =>
  call<{ id: string }>('/api/tables', { method: 'POST', body: JSON.stringify(req) });

export const tableSocketUrl = (id: string) =>
  `${SERVER_URL!.replace(/^http/, 'ws')}/api/tables/${encodeURIComponent(id)}/ws`;
