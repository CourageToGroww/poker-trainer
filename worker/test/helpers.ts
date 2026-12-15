import { exports } from 'cloudflare:workers';
import type { ServerMessage } from '../../src/protocol/messages';

export const ORIGIN = 'http://localhost:5173';
const BASE = 'https://mp.test';

let ipCounter = 0;
/** A distinct client IP per call, so the per-IP create limit does not leak between tests. */
export const freshIp = () => `203.0.113.${++ipCounter}`;
export const freshToken = () => crypto.randomUUID().replace(/-/g, '');

export const api = (path: string, init: RequestInit = {}) =>
  exports.default.fetch(`${BASE}${path}`, {
    ...init,
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', ...(init.headers as Record<string, string>) },
  });

export const createTable = async (
  body: Partial<{ token: string; blinds: string; seats: number; private: boolean }> = {},
  ip = freshIp(),
) => {
  const res = await api('/api/tables', {
    method: 'POST',
    headers: { 'CF-Connecting-IP': ip },
    body: JSON.stringify({ token: freshToken(), blinds: '1/2', seats: 6, private: false, ...body }),
  });
  return res;
};

export const newTableId = async (body: Parameters<typeof createTable>[0] = {}) => {
  const res = await createTable(body);
  if (res.status !== 201) throw new Error(`create failed: ${res.status} ${await res.text()}`);
  return ((await res.json()) as { id: string }).id;
};

type Msg<T extends ServerMessage['type']> = Extract<ServerMessage, { type: T }>;

/** A test WebSocket client that queues what the Table sends. */
export class Client {
  private inbox: ServerMessage[] = [];
  private waiters: (() => void)[] = [];
  closed: { code: number } | null = null;

  private constructor(readonly ws: WebSocket) {
    ws.addEventListener('message', (e) => {
      this.inbox.push(JSON.parse(e.data as string));
      this.waiters.splice(0).forEach((w) => w());
    });
    ws.addEventListener('close', (e) => {
      this.closed = { code: e.code };
      this.waiters.splice(0).forEach((w) => w());
    });
  }

  static async open(tableId: string, origin = ORIGIN, ip = freshIp()): Promise<Client> {
    const res = await exports.default.fetch(`${BASE}/api/tables/${tableId}/ws`, {
      headers: { Upgrade: 'websocket', Origin: origin, 'CF-Connecting-IP': ip },
    });
    if (!res.webSocket) throw new Error(`no websocket: ${res.status}`);
    res.webSocket.accept();
    return new Client(res.webSocket);
  }

  static async join(tableId: string, nickname: string, token = freshToken()) {
    const c = await Client.open(tableId);
    c.send({ type: 'join', token, nickname });
    const welcome = await c.next('welcome');
    return { client: c, token, seat: welcome.seat };
  }

  send(message: unknown) {
    this.ws.send(typeof message === 'string' ? message : JSON.stringify(message));
  }

  /** Resolves with the next message of this type (skipping others), or fails after a timeout. */
  async next<T extends ServerMessage['type']>(type: T, where: (m: Msg<T>) => boolean = () => true): Promise<Msg<T>> {
    const deadline = Date.now() + 2000;
    for (;;) {
      const i = this.inbox.findIndex((m) => m.type === type && where(m as Msg<T>));
      if (i !== -1) return this.inbox.splice(i, 1)[0] as Msg<T>;
      if (Date.now() > deadline) throw new Error(`timed out waiting for ${type}; inbox: ${JSON.stringify(this.inbox.map((m) => m.type))}`);
      await new Promise<void>((resolve) => {
        this.waiters.push(resolve);
        setTimeout(resolve, 50);
      });
    }
  }

  /** The latest state message, dropping older ones. */
  async latestState(where: (m: Msg<'state'>) => boolean = () => true) {
    let found = await this.next('state', where);
    for (;;) {
      const i = this.inbox.findIndex((m) => m.type === 'state' && where(m as Msg<'state'>));
      if (i === -1) return found;
      found = this.inbox.splice(i, 1)[0] as Msg<'state'>;
    }
  }

  /** Drops everything received so far, so later waits only see what happens next. */
  drain() {
    this.inbox = [];
  }

  close() {
    this.ws.close(1000, 'bye');
  }
}
