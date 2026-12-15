/**
 * A live connection to one Multiplayer Table: joins with your token and
 * nickname, keeps the latest view, and reconnects on its own after a drop.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { TableView } from '../engine/table';
import type { ClientMessage, QuickReaction, ServerMessage } from '../protocol/messages';
import { tableSocketUrl } from './api';
import { getToken } from './identity';

export type ConnectionStatus = 'connecting' | 'live' | 'reconnecting' | 'ended';

export interface Reaction {
  key: string;
  seat: number;
  reaction: QuickReaction;
}

export interface TableConnection {
  status: ConnectionStatus;
  view: TableView | null;
  seat: number | null;
  /** Latest error code from the server, cleared after a few seconds. */
  error: string | null;
  /** Why the connection ended, when it has. */
  ended: 'left' | 'replaced' | 'table-closed' | 'refused' | 'flooding' | 'timed-out' | 'removed' | 'never-started' | null;
  reactions: Reaction[];
  /** Server time minus local time, for drawing the Action Clock. */
  clockOffset: number;
  send: (message: Exclude<ClientMessage, { type: 'join' }>) => void;
}

/** Errors that mean the join itself was refused: reconnecting would not help. */
const JOIN_REFUSALS = new Set(['nickname-taken', 'table-full', 'bad-message', 'table-closed', 'removed']);
const REACTION_MS = 3200;
const ERROR_MS = 4500;

export const useTable = (tableId: string, nickname: string): TableConnection => {
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [view, setView] = useState<TableView | null>(null);
  const [seat, setSeat] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ended, setEnded] = useState<TableConnection['ended']>(null);
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [clockOffset, setClockOffset] = useState(0);
  const socket = useRef<WebSocket | null>(null);

  useEffect(() => {
    let stopped = false;
    let attempt = 0;
    let joined = false;
    let retry: number | undefined;
    let errorTimer: number | undefined;

    const finish = (reason: NonNullable<TableConnection['ended']>) => {
      stopped = true;
      setEnded(reason);
      setStatus('ended');
      socket.current?.close(1000);
    };

    const connect = () => {
      const ws = new WebSocket(tableSocketUrl(tableId));
      socket.current = ws;
      ws.onopen = () => {
        ws.send(JSON.stringify({ type: 'join', token: getToken(), nickname }));
      };
      ws.onmessage = (event) => {
        let message: ServerMessage;
        try {
          message = JSON.parse(String(event.data)) as ServerMessage;
        } catch {
          return;
        }
        switch (message.type) {
          case 'welcome':
            joined = true;
            attempt = 0;
            setSeat(message.seat);
            setStatus('live');
            break;
          case 'state':
            setView(message.view);
            setClockOffset(message.serverTime - Date.now());
            break;
          case 'reaction': {
            const r = { ...message, key: `${message.seat}-${Date.now()}-${Math.random()}` };
            setReactions((list) => [...list.filter((x) => x.seat !== r.seat), r]);
            window.setTimeout(() => setReactions((list) => list.filter((x) => x.key !== r.key)), REACTION_MS);
            break;
          }
          case 'error':
            if (!joined && JOIN_REFUSALS.has(message.code)) {
              setError(message.code);
              finish('refused');
              return;
            }
            setError(message.code);
            window.clearTimeout(errorTimer);
            errorTimer = window.setTimeout(() => setError(null), ERROR_MS);
            break;
          case 'closed':
            finish(message.reason);
            break;
        }
      };
      ws.onclose = () => {
        if (stopped) return;
        joined = false;
        setStatus('reconnecting');
        const delay = Math.min(8000, 500 * 2 ** attempt++);
        retry = window.setTimeout(connect, delay);
      };
    };

    connect();
    return () => {
      stopped = true;
      window.clearTimeout(retry);
      window.clearTimeout(errorTimer);
      socket.current?.close(1000);
      socket.current = null;
    };
  }, [tableId, nickname]);

  const send = useCallback((message: Exclude<ClientMessage, { type: 'join' }>) => {
    const ws = socket.current;
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message));
  }, []);

  return { status, view, seat, error, ended, reactions, clockOffset, send };
};
