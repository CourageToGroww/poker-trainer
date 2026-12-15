import { env } from 'cloudflare:workers';
import { evictDurableObject, runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import type { Table } from '../src/table';
import { api, Client, freshToken, newTableId } from './helpers';

const stubFor = (id: string) => env.TABLE.get(env.TABLE.idFromName(id));

/** Seats two players, has Ann (the Host) press Start, and waits for the first Hand. */
const twoPlayers = async () => {
  const id = await newTableId();
  const ann = await Client.join(id, 'Ann');
  const bob = await Client.join(id, 'Bob');
  ann.client.send({ type: 'start' });
  const annState = await ann.client.latestState((m) => !!m.view.hand);
  const bobState = await bob.client.latestState((m) => !!m.view.hand);
  return { id, ann, bob, annState, bobState };
};

describe('joining a table', () => {
  it('welcomes a player into a seat and deals once two are seated', async () => {
    const { ann, bob, annState, bobState } = await twoPlayers();
    expect(ann.seat).toBe(0);
    expect(bob.seat).toBe(1);
    expect(annState.view.hand!.number).toBe(1);
    expect(annState.view.you!.holeCards).toHaveLength(2);
    expect(bobState.view.you!.holeCards).toHaveLength(2);
    expect(annState.view.you!.holeCards).not.toEqual(bobState.view.you!.holeCards);
  });

  it('never sends one player another player’s cards or token', async () => {
    const { ann, bob, annState } = await twoPlayers();
    const text = JSON.stringify(annState);
    for (const c of (await bob.client.latestState()).view.you!.holeCards) {
      expect(text).not.toContain(JSON.stringify(c));
    }
    expect(text).not.toContain(bob.token);
    expect(text).not.toContain(ann.token);
  });

  it('refuses a nickname already at the table', async () => {
    const id = await newTableId();
    await Client.join(id, 'Ann');
    const c = await Client.open(id);
    c.send({ type: 'join', token: crypto.randomUUID().replace(/-/g, ''), nickname: 'ann' });
    expect((await c.next('error')).code).toBe('nickname-taken');
  });

  it('refuses a full table', async () => {
    const id = await newTableId({ seats: 2 });
    await Client.join(id, 'Ann');
    await Client.join(id, 'Bob');
    const c = await Client.open(id);
    c.send({ type: 'join', token: crypto.randomUUID().replace(/-/g, ''), nickname: 'Cat' });
    expect((await c.next('error')).code).toBe('table-full');
  });

  it('ignores game messages before joining', async () => {
    const c = await Client.open(await newTableId());
    c.send({ type: 'act', action: { type: 'fold' } });
    expect((await c.next('error')).code).toBe('not-joined');
  });

  it('rejects messages that do not parse', async () => {
    const c = await Client.open(await newTableId());
    c.send('{"type":"join","token":"short","nickname":"Ann"}');
    expect((await c.next('error')).code).toBe('bad-message');
  });

  it('updates the player count in the lobby', async () => {
    const { id } = await twoPlayers();
    const info = (await (await api(`/api/tables/${id}`)).json()) as { players: number };
    expect(info.players).toBe(2);
  });
});

describe('playing', () => {
  it('rejects acting out of turn and broadcasts a legal action', async () => {
    const { ann, bob, annState } = await twoPlayers();
    const first = annState.view.hand!.toAct === ann.seat ? ann : bob;
    const second = first === ann ? bob : ann;
    second.client.send({ type: 'act', action: { type: 'call' } });
    expect((await second.client.next('error')).code).toBe('not-your-turn');
    first.client.send({ type: 'act', action: { type: 'fold' } });
    const after = await second.client.latestState((m) => !!m.view.hand?.over);
    expect(after.view.seats[second.seat]!.won).toBe(3);
  });

  it('acts for a player whose Action Clock runs out', async () => {
    const { id, ann, annState } = await twoPlayers();
    const stub = stubFor(id);
    await runInDurableObject(stub, (instance: Table) => instance.rewindForTest(30_000));
    // The alarm may already have fired on its own; running it again is harmless.
    await runDurableObjectAlarm(stub);
    const after = await ann.client.latestState((m) => !!m.view.hand?.over || (m.view.hand?.log.some((l) => l.auto && l.type !== 'post') ?? false));
    const auto = after.view.hand!.log.find((l) => l.auto && l.type !== 'post')!;
    expect(auto.seat).toBe(annState.view.hand!.toAct);
  });

  it('broadcasts a quick reaction, and refuses one sent too soon after another', async () => {
    const { ann, bob } = await twoPlayers();
    ann.client.send({ type: 'react', reaction: 'good-luck' });
    expect(await bob.client.next('reaction')).toEqual({ type: 'reaction', seat: ann.seat, reaction: 'good-luck' });
    ann.client.send({ type: 'react', reaction: 'thanks' });
    expect((await ann.client.next('error')).code).toBe('too-fast');
  });
});

describe('connections', () => {
  it('shows a disconnected player to the others and restores the seat on reconnect', async () => {
    const { id, ann, bob } = await twoPlayers();
    ann.client.drain();
    bob.client.close();
    await ann.client.latestState((m) => m.view.seats[bob.seat]?.connected === false);

    const again = await Client.open(id);
    again.send({ type: 'join', token: bob.token, nickname: 'Whatever' });
    expect((await again.next('welcome')).seat).toBe(bob.seat);
    const view = (await again.latestState()).view;
    expect(view.seats[bob.seat]!.nickname).toBe('Bob');
    expect(view.you!.holeCards).toHaveLength(2);
  });

  it('closes the older connection when the same player connects twice', async () => {
    const { id, bob } = await twoPlayers();
    const again = await Client.open(id);
    again.send({ type: 'join', token: bob.token, nickname: 'Bob' });
    await again.next('welcome');
    await bob.client.next('closed');
  });

  it('frees the seat when a player leaves', async () => {
    const { id, ann, bob } = await twoPlayers();
    ann.client.drain();
    bob.client.send({ type: 'leave' });
    await ann.client.latestState((m) => m.view.seats[bob.seat] === null);
    const info = (await (await api(`/api/tables/${id}`)).json()) as { players: number };
    expect(info.players).toBe(1);
  });

  it('keeps playing after the Table is evicted from memory', async () => {
    const { id, ann, bob, annState } = await twoPlayers();
    await evictDurableObject(stubFor(id));
    const first = annState.view.hand!.toAct === ann.seat ? ann : bob;
    first.client.send({ type: 'act', action: { type: 'fold' } });
    const after = await first.client.latestState((m) => !!m.view.hand?.over);
    expect(after.view.hand!.over).toBe(true);
  });

  it('acts for a disconnected player when it is their turn, then sits them out', async () => {
    const { id, ann, bob, annState } = await twoPlayers();
    const actor = annState.view.hand!.toAct === ann.seat ? ann : bob;
    const other = actor === ann ? bob : ann;
    other.client.drain();
    actor.client.close();
    await other.client.latestState((m) => m.view.seats[actor.seat]?.connected === false);
    await runInDurableObject(stubFor(id), (instance: Table) => instance.rewindForTest(10_000));
    await runDurableObjectAlarm(stubFor(id));
    const after = await other.client.latestState((m) => m.view.seats[actor.seat]?.status === 'sitting-out');
    expect(after.view.seats[actor.seat]!.status).toBe('sitting-out');
  });

  it('frees a disconnected player’s seat after five minutes', async () => {
    const { id, ann, bob } = await twoPlayers();
    ann.client.drain();
    bob.client.close();
    await ann.client.latestState((m) => m.view.seats[bob.seat]?.connected === false);
    await runInDurableObject(stubFor(id), (instance: Table) => instance.rewindForTest(5 * 60_000));
    await runDurableObjectAlarm(stubFor(id));
    await ann.client.latestState((m) => m.view.seats[bob.seat] === null);
  });
});

describe('closing', () => {
  it('closes a table nobody has sat at for five minutes and removes it from the lobby', async () => {
    const id = await newTableId();
    await runInDurableObject(stubFor(id), (instance: Table) => instance.rewindForTest(5 * 60_000));
    await runDurableObjectAlarm(stubFor(id));
    expect((await api(`/api/tables/${id}`)).status).toBe(404);
    await expect(Client.open(id)).rejects.toThrow(/404/);
  });

  it('closes a table five minutes after the last player leaves', async () => {
    const id = await newTableId();
    const ann = await Client.join(id, 'Ann');
    ann.client.send({ type: 'leave' });
    await ann.client.next('closed');
    await runInDurableObject(stubFor(id), (instance: Table) => instance.rewindForTest(5 * 60_000));
    await runDurableObjectAlarm(stubFor(id));
    expect((await api(`/api/tables/${id}`)).status).toBe(404);
  });

  it('keeps a reconnecting player in the game after they were sat out for disconnecting', async () => {
    const { id, ann, bob, annState } = await twoPlayers();
    const actor = annState.view.hand!.toAct === ann.seat ? ann : bob;
    const other = actor === ann ? bob : ann;
    other.client.drain();
    actor.client.close();
    await other.client.latestState((m) => m.view.seats[actor.seat]?.connected === false);
    await runInDurableObject(stubFor(id), (instance: Table) => instance.rewindForTest(10_000));
    await runDurableObjectAlarm(stubFor(id));
    await other.client.latestState((m) => m.view.seats[actor.seat]?.status === 'sitting-out');
    const again = await Client.open(id);
    again.send({ type: 'join', token: actor.token, nickname: 'Again' });
    await again.next('welcome');
    const view = (await again.latestState((m) => m.view.seats[actor.seat]?.status === 'active')).view;
    expect(view.seats[actor.seat]!.status).toBe('active');
  });
});

describe('keeping tables free for real players', () => {
  it('closes a connection that never joins within ten seconds', async () => {
    const id = await newTableId();
    const idle = await Client.open(id);
    await runInDurableObject(stubFor(id), (instance: Table) => instance.rewindForTest(10_000));
    await runDurableObjectAlarm(stubFor(id));
    await idle.next('closed');
  });

  it('allows at most four connections from one address', async () => {
    const id = await newTableId();
    for (let i = 0; i < 4; i++) await Client.open(id, undefined, '198.51.100.7');
    await expect(Client.open(id, undefined, '198.51.100.7')).rejects.toThrow(/429/);
    await Client.open(id, undefined, '198.51.100.8');
  });

  it('closes a connection that keeps flooding the table', async () => {
    const c = await Client.open(await newTableId());
    for (let i = 0; i < 70; i++) c.send({ type: 'sitOut' });
    await c.next('closed');
  });

  it('removes a player who has been sitting out for ten minutes', async () => {
    const { id, ann, bob } = await twoPlayers();
    bob.client.send({ type: 'sitOut' });
    await ann.client.latestState((m) => m.view.seats[bob.seat]?.status === 'sitting-out');
    ann.client.drain();
    await runInDurableObject(stubFor(id), (instance: Table) => instance.rewindForTest(10 * 60_000));
    await runDurableObjectAlarm(stubFor(id));
    await ann.client.latestState((m) => m.view.seats[bob.seat] === null);
  });

  it('closes a started table where no hand has started for fifteen minutes', async () => {
    const { id, ann, bob } = await twoPlayers();
    bob.client.send({ type: 'leave' });
    await ann.client.latestState((m) => m.view.seats[bob.seat] === null);
    await runInDurableObject(stubFor(id), (instance: Table) => instance.rewindForTest(15 * 60_000));
    await runDurableObjectAlarm(stubFor(id));
    await ann.client.next('closed');
    expect((await api(`/api/tables/${id}`)).status).toBe(404);
  });
});

describe('hosting', () => {
  it('deals nothing until the Host presses Start', async () => {
    const id = await newTableId();
    const ann = await Client.join(id, 'Ann');
    const bob = await Client.join(id, 'Bob');
    const waiting = await bob.client.latestState((m) => m.view.seats[bob.seat] !== null);
    expect(waiting.view).toMatchObject({ host: ann.seat, started: false, hand: null });
    bob.client.send({ type: 'start' });
    expect((await bob.client.next('error')).code).toBe('not-host');
    ann.client.send({ type: 'start' });
    const dealt = await bob.client.latestState((m) => !!m.view.hand);
    expect(dealt.view.started).toBe(true);
  });

  it('gives the Host role to the creator even if someone else sat down first', async () => {
    const creator = freshToken();
    const id = await newTableId({ token: creator });
    const bob = await Client.join(id, 'Bob');
    const ann = await Client.join(id, 'Ann', creator);
    const view = (await bob.client.latestState((m) => m.view.host === ann.seat)).view;
    expect(view.host).toBe(ann.seat);
  });

  it('lets the Host remove a player while Waiting, who then cannot rejoin', async () => {
    const id = await newTableId();
    const ann = await Client.join(id, 'Ann');
    const bob = await Client.join(id, 'Bob');
    ann.client.send({ type: 'remove', seat: bob.seat });
    expect((await bob.client.next('closed')).reason).toBe('removed');
    await ann.client.latestState((m) => m.view.seats[bob.seat] === null);
    const again = await Client.open(id);
    again.send({ type: 'join', token: bob.token, nickname: 'Bob' });
    expect((await again.next('error')).code).toBe('removed');
  });

  it('passes the Host role on when the Host leaves while Waiting', async () => {
    const id = await newTableId();
    const ann = await Client.join(id, 'Ann');
    const bob = await Client.join(id, 'Bob');
    ann.client.send({ type: 'leave' });
    const view = (await bob.client.latestState((m) => m.view.seats[ann.seat] === null)).view;
    expect(view.host).toBe(bob.seat);
  });

  it('closes a table that was never started thirty minutes after it opened', async () => {
    const id = await newTableId();
    const ann = await Client.join(id, 'Ann');
    await runInDurableObject(stubFor(id), (instance: Table) => instance.rewindForTest(20 * 60_000));
    await runDurableObjectAlarm(stubFor(id));
    expect(ann.client.closed).toBeNull();
    await runInDurableObject(stubFor(id), (instance: Table) => instance.rewindForTest(10 * 60_000));
    await runDurableObjectAlarm(stubFor(id));
    expect((await ann.client.next('closed')).reason).toBe('never-started');
    expect((await api(`/api/tables/${id}`)).status).toBe(404);
  });

  it('shows the Host and whether the table has started in the lobby', async () => {
    const id = await newTableId();
    const ann = await Client.join(id, 'Ann');
    await Client.join(id, 'Bob');
    await ann.client.latestState((m) => m.view.seats.filter(Boolean).length === 2);
    expect(await (await api(`/api/tables/${id}`)).json()).toMatchObject({ host: 'Ann', status: 'waiting', players: 2 });
    ann.client.send({ type: 'start' });
    await ann.client.latestState((m) => !!m.view.hand);
    expect(await (await api(`/api/tables/${id}`)).json()).toMatchObject({ host: 'Ann', status: 'playing' });
  });
});
