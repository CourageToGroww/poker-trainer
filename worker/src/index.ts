/**
 * Multiplayer API.
 *
 *   GET  /api/tables            public Tables in the Lobby
 *   POST /api/tables            create a Table
 *   GET  /api/tables/:id        one Table (public or private) by id
 *   GET  /api/tables/:id/ws     WebSocket connection to a Table
 *
 * Every route requires an Origin from ALLOWED_ORIGINS.
 */
import { CreateTableRequest } from '../../src/protocol/messages';
import { allowedOrigins, corsHeaders, errorResponse, ipKey, json, readLimited, sha256, TABLE_ID } from './http';
import { LOBBY_NAME } from './lobby';

export { Lobby } from './lobby';
export { Table } from './table';

const MAX_BODY_BYTES = 1024;

const lobbyStub = (env: Env) => {
  return env.LOBBY.get(env.LOBBY.idFromName(LOBBY_NAME));
};

export default {
  async fetch(request, env): Promise<Response> {
    const origin = request.headers.get('Origin');
    if (!origin || !allowedOrigins(env).has(origin)) return errorResponse(403, 'origin-not-allowed', null);

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(origin) });

    const path = new URL(request.url).pathname;
    try {
      if (path === '/api/tables') {
        if (request.method === 'GET') return json(await lobbyStub(env).list(), 200, origin);
        if (request.method === 'POST') return await createTable(request, env, origin);
        return errorResponse(405, 'method-not-allowed', origin);
      }

      const match = /^\/api\/tables\/([^/]+)(\/ws)?$/.exec(path);
      if (match && request.method === 'GET') {
        const [, id, ws] = match;
        if (!TABLE_ID.test(id)) return errorResponse(404, 'not-found', origin);
        if (ws) {
          if (request.headers.get('Upgrade') !== 'websocket') return errorResponse(426, 'expected-websocket', origin);
          // Only wake a Table the Lobby knows about.
          if (!(await lobbyStub(env).info(id))) return errorResponse(404, 'not-found', origin);
          return env.TABLE.get(env.TABLE.idFromName(id)).fetch(request);
        }
        const info = await lobbyStub(env).info(id);
        return info ? json(info, 200, origin) : errorResponse(404, 'not-found', origin);
      }

      return errorResponse(404, 'not-found', origin);
    } catch {
      return errorResponse(500, 'server-error', origin);
    }
  },
} satisfies ExportedHandler<Env>;

async function createTable(request: Request, env: Env, origin: string): Promise<Response> {
  const declared = Number(request.headers.get('Content-Length') ?? '0');
  if (declared > MAX_BODY_BYTES) return errorResponse(413, 'too-large', origin);
  const text = await readLimited(request, MAX_BODY_BYTES);
  if (text === null) return errorResponse(413, 'too-large', origin);

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return errorResponse(400, 'bad-request', origin);
  }
  const parsed = CreateTableRequest.safeParse(body);
  if (!parsed.success) return errorResponse(400, 'bad-request', origin);

  const tokenHash = await sha256(parsed.data.token);
  const keys = [`token:${tokenHash}`];
  // Cloudflare always sets this in production; it is absent only in local development.
  const ip = request.headers.get('CF-Connecting-IP');
  if (ip) keys.push(`ip:${await sha256(ipKey(ip))}`);

  const result = await lobbyStub(env).create(keys, {
    blinds: parsed.data.blinds,
    seats: parsed.data.seats,
    private: parsed.data.private,
    hostTokenHash: tokenHash,
  });
  if (result.ok) return json({ id: result.id }, 201, origin);
  return result.error === 'rate-limited'
    ? errorResponse(429, 'rate-limited', origin)
    : errorResponse(503, 'too-many-tables', origin);
}
