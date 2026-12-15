import { beforeEach, describe, expect, it } from 'vitest';
import { Token } from '../protocol/messages';
import { errorText, getToken, loadNickname, saveNickname } from './identity';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  globalThis.localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
    key: () => null,
    length: 0,
  } as Storage;
});

describe('your browser identity', () => {
  it('makes one token the server accepts and keeps it', () => {
    const t = getToken();
    expect(Token.safeParse(t).success).toBe(true);
    expect(getToken()).toBe(t);
  });

  it('replaces a stored token the server would reject', () => {
    store.set('holdem.token', 'bad');
    expect(Token.safeParse(getToken()).success).toBe(true);
  });

  it('remembers a valid nickname only', () => {
    saveNickname('  River  Rat ');
    expect(loadNickname()).toBe('River Rat');
    store.set('holdem.nickname', '<b>');
    expect(loadNickname()).toBe('');
  });
});

describe('error messages', () => {
  it('explains rule errors in plain words', () => {
    expect(errorText('nickname-taken')).toMatch(/someone at this table/i);
    expect(errorText('rate-limited')).toMatch(/minute/);
    expect(errorText('something-new')).toMatch(/went wrong/i);
  });
});

describe('hosting messages', () => {
  it('explains the hosting errors in plain words', () => {
    expect(errorText('removed')).toBe('The host removed you from this table.');
    expect(errorText('not-enough-players')).toBe('You need at least one more player to start.');
  });
});
