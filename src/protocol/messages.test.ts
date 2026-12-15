import { describe, expect, it } from 'vitest';
import { BLINDS, CreateTableRequest, MAX_MESSAGE_BYTES, Nickname, parseClientMessage, tableConfigFor } from './messages';

const TOKEN = 'a'.repeat(32);

describe('nicknames', () => {
  it.each(['Al', 'river_rat', 'Two Pair', 'x-9', 'A'.repeat(16)])('accepts %s', (name) => {
    expect(Nickname.safeParse(name).success).toBe(true);
  });

  it('collapses repeated spaces so look-alike names match', () => {
    expect(Nickname.parse('Al   ice')).toBe('Al ice');
  });

  it('trims surrounding spaces', () => {
    expect(Nickname.parse('  Jo  ')).toBe('Jo');
  });

  it.each(['A', 'A'.repeat(17), '<script>', 'émile', 'a.b', '', '   '])('rejects %j', (name) => {
    expect(Nickname.safeParse(name).success).toBe(false);
  });
});

describe('creating a table', () => {
  it('accepts a preset and a seat count from 2 to 8', () => {
    expect(CreateTableRequest.safeParse({ token: TOKEN, blinds: '5/10', seats: 6, private: false }).success).toBe(true);
  });

  it.each([
    { token: TOKEN, blinds: '3/6', seats: 6, private: false },
    { token: TOKEN, blinds: '1/2', seats: 9, private: false },
    { token: TOKEN, blinds: '1/2', seats: 1, private: false },
    { token: TOKEN, blinds: '1/2', seats: 2.5, private: false },
    { token: 'short', blinds: '1/2', seats: 6, private: false },
    { token: TOKEN, blinds: '1/2', seats: 6, private: false, buyIn: 1_000_000 },
  ])('rejects %j', (body) => {
    expect(CreateTableRequest.safeParse(body).success).toBe(false);
  });

  it('gives a buy-in of 100 big blinds', () => {
    expect(tableConfigFor('25/50', 4)).toEqual({ smallBlind: 25, bigBlind: 50, buyIn: 5000, maxSeats: 4, actionMs: 30_000 });
    expect(Object.keys(BLINDS)).toEqual(['1/2', '5/10', '25/50']);
  });
});

describe('client messages', () => {
  it('parses a join', () => {
    expect(parseClientMessage(JSON.stringify({ type: 'join', token: TOKEN, nickname: ' Ann ' }))).toEqual({
      ok: true,
      message: { type: 'join', token: TOKEN, nickname: 'Ann' },
    });
  });

  it('parses each action', () => {
    for (const action of [{ type: 'fold' }, { type: 'check' }, { type: 'call' }, { type: 'raise', to: 40 }]) {
      expect(parseClientMessage(JSON.stringify({ type: 'act', action })).ok).toBe(true);
    }
  });

  it.each([
    ['binary data', new ArrayBuffer(4)],
    ['not JSON', '{nope'],
    ['an unknown type', JSON.stringify({ type: 'deal' })],
    ['extra fields', JSON.stringify({ type: 'sitOut', admin: true })],
    ['a fractional raise', JSON.stringify({ type: 'act', action: { type: 'raise', to: 10.5 } })],
    ['a negative raise', JSON.stringify({ type: 'act', action: { type: 'raise', to: -5 } })],
    ['a free-text reaction', JSON.stringify({ type: 'react', reaction: 'you are bad' })],
    ['an oversized message', JSON.stringify({ type: 'join', token: TOKEN, nickname: 'x'.repeat(MAX_MESSAGE_BYTES) })],
  ])('rejects %s', (_label, raw) => {
    expect(parseClientMessage(raw as string | ArrayBuffer).ok).toBe(false);
  });
});
