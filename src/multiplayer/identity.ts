/** Your anonymous Multiplayer identity: a secret token and a remembered nickname. */
import { Nickname, Token } from '../protocol/messages';

const TOKEN_KEY = 'holdem.token';
const NICKNAME_KEY = 'holdem.nickname';

const newToken = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

/** The token that proves which seat is yours. Kept in this browser only. */
export const getToken = (): string => {
  const stored = localStorage.getItem(TOKEN_KEY);
  if (stored && Token.safeParse(stored).success) return stored;
  const token = newToken();
  localStorage.setItem(TOKEN_KEY, token);
  return token;
};

export const loadNickname = (): string => {
  const parsed = Nickname.safeParse(localStorage.getItem(NICKNAME_KEY) ?? '');
  return parsed.success ? parsed.data : '';
};

export const saveNickname = (name: string): void => {
  const parsed = Nickname.safeParse(name);
  if (parsed.success) localStorage.setItem(NICKNAME_KEY, parsed.data);
};

const MESSAGES: Record<string, string> = {
  'nickname-taken': 'Someone at this table already uses that nickname. Pick another.',
  'table-full': 'This table is full. Try another table or start your own.',
  'rate-limited': 'You can start one table a minute. Join an open table, or try again shortly.',
  'too-many-tables': 'All tables are in use right now. Join an open table, or try again in a few minutes.',
  'not-found': 'That table has closed. Tables close after everyone has left.',
  'origin-not-allowed': 'This page cannot reach the game server.',
  'too-fast': 'Slow down a little.',
  'not-your-turn': 'It is not your turn yet.',
  'cannot-check': 'You are facing a bet: call, raise or fold.',
  'raise-too-small': 'That raise is smaller than the minimum.',
  'not-enough-chips': 'You do not have that many chips.',
  'raise-not-allowed': 'You cannot raise again here: you can call or fold.',
  'no-chips': 'You are out of chips. Rebuy to play again.',
  'has-chips': 'You can rebuy only when you are out of chips.',
  'hand-in-progress': 'Wait for this hand to finish.',
  'bad-message': 'That did not go through. Reload the page if it keeps happening.',
  offline: 'Cannot reach the game server. Check your connection.',
  removed: 'The host removed you from this table.',
  'not-enough-players': 'You need at least one more player to start.',
  'not-host': 'Only the host can do that.',
  'already-started': 'The game has already started.',
  'no-player': 'That seat is empty.',
};

export const errorText = (code: string): string =>
  MESSAGES[code] ?? 'Something went wrong. Reload the page and try again.';
