import { env, exports } from 'cloudflare:workers';
import { runInDurableObject } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { LOBBY_NAME } from '../src/lobby';
import { api, createTable, freshIp, freshToken, ORIGIN } from './helpers';

const listTables = async () => (await (await api('/api/tables')).json()) as { id: string; private?: boolean }[];

describe('creating and listing tables', () => {
  it('creates a public table and lists it', async () => {
    const res = await createTable({ blinds: '5/10', seats: 4 });
    expect(res.status).toBe(201);
    const { id } = (await res.json()) as { id: string };
    expect(id).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(await listTables()).toContainEqual({ id, blinds: '5/10', seats: 4, players: 0, host: null, status: 'waiting', seated: [] });
  });

  it('keeps a private table out of the list but finds it by id', async () => {
    const { id } = (await (await createTable({ private: true })).json()) as { id: string };
    expect((await listTables()).map((t) => t.id)).not.toContain(id);
    const info = await api(`/api/tables/${id}`);
    expect(info.status).toBe(200);
    expect(await info.json()).toEqual({ id, blinds: '1/2', seats: 6, players: 0, host: null, status: 'waiting', seated: [] });
  });

  it.each([
    ['an unknown preset', { blinds: '2/4' }],
    ['too many seats', { seats: 9 }],
    ['a bad token', { token: 'x' }],
  ])('rejects %s', async (_label, body) => {
    expect((await createTable(body)).status).toBe(400);
  });

  it('rejects a body that is not JSON', async () => {
    const res = await api('/api/tables', { method: 'POST', body: '{nope', headers: { 'CF-Connecting-IP': freshIp() } });
    expect(res.status).toBe(400);
  });

  it('rejects an oversized body sent without a length', async () => {
    const chunks = new ReadableStream({
      start(c) {
        c.enqueue(new TextEncoder().encode('x'.repeat(3000)));
        c.close();
      },
    });
    const res = await api('/api/tables', { method: 'POST', body: chunks, headers: { 'CF-Connecting-IP': freshIp() } });
    expect(res.status).toBe(413);
  });

  it('forgets a listed table that has shown no players for ten minutes', async () => {
    const lobby = env.LOBBY.get(env.LOBBY.idFromName(LOBBY_NAME));
    const id = `orphan-${crypto.randomUUID()}`;
    await runInDurableObject(lobby, (_instance, state) => {
      state.storage.sql.exec(
        'INSERT INTO tables (id, blinds, seats, private, players, created_at, updated_at) VALUES (?, ?, ?, 0, 0, ?, ?)',
        id, '1/2', 6, Date.now() - 11 * 60_000, Date.now() - 11 * 60_000,
      );
    });
    expect((await listTables()).map((t) => t.id)).not.toContain(id);
  });

  it('treats IPv6 addresses in the same /64 as one address', async () => {
    expect((await createTable({}, '2001:db8:1:2::1')).status).toBe(201);
    expect((await createTable({}, '2001:db8:1:2:ffff::9')).status).toBe(429);
  });

  it('rejects an oversized body', async () => {
    const res = await api('/api/tables', { method: 'POST', body: 'x'.repeat(5000), headers: { 'CF-Connecting-IP': freshIp() } });
    expect(res.status).toBe(413);
  });

  it('allows one table per token per minute', async () => {
    const token = freshToken();
    expect((await createTable({ token })).status).toBe(201);
    expect((await createTable({ token })).status).toBe(429);
  });

  it('allows one table per IP address per minute', async () => {
    const ip = freshIp();
    expect((await createTable({}, ip)).status).toBe(201);
    expect((await createTable({}, ip)).status).toBe(429);
  });

  it('stops at 50 open tables', async () => {
    const lobby = env.LOBBY.get(env.LOBBY.idFromName(LOBBY_NAME));
    const filler = `filler-${crypto.randomUUID()}`;
    await runInDurableObject(lobby, (_instance, state) => {
      for (let i = 0; i < 60; i++) {
        state.storage.sql.exec(
          'INSERT INTO tables (id, blinds, seats, private, players, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
          `${filler}-${i}`,
          '1/2',
          6,
          0,
          0,
          Date.now(),
          Date.now(),
        );
      }
    });
    try {
      expect((await createTable()).status).toBe(503);
    } finally {
      await runInDurableObject(lobby, (_instance, state) => {
        state.storage.sql.exec('DELETE FROM tables WHERE id LIKE ?', `${filler}-%`);
      });
    }
  });
});

describe('who may call the server', () => {
  it('answers a CORS preflight from an allowed origin', async () => {
    const res = await exports.default.fetch('https://mp.test/api/tables', {
      method: 'OPTIONS',
      headers: { Origin: ORIGIN, 'Access-Control-Request-Method': 'POST' },
    });
    expect(res.status).toBe(204);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
  });

  it('refuses other origins', async () => {
    const res = await api('/api/tables', { headers: { Origin: 'https://evil.example' } });
    expect(res.status).toBe(403);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('refuses a Table connection from another origin', async () => {
    const id = (await (await createTable()).json()) as { id: string };
    const res = await exports.default.fetch(`https://mp.test/api/tables/${id.id}/ws`, {
      headers: { Upgrade: 'websocket', Origin: 'https://evil.example' },
    });
    expect(res.status).toBe(403);
  });

  it('returns 404 for a table that does not exist', async () => {
    const res = await exports.default.fetch('https://mp.test/api/tables/AAAAAAAAAAAAAAAAAAAAAA/ws', {
      headers: { Upgrade: 'websocket', Origin: ORIGIN },
    });
    expect(res.status).toBe(404);
    expect((await api('/api/tables/not-an-id')).status).toBe(404);
  });

  it('returns 404 for unknown paths', async () => {
    expect((await api('/nope')).status).toBe(404);
  });
});
