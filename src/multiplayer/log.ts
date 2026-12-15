/** The current Hand's betting, as short sentences for the side column. */
import type { TableView } from '../engine/table';

export interface LogLine {
  kind: 'street' | 'action';
  text: string;
}

const STREET = { preflop: 'Preflop', flop: 'Flop', turn: 'Turn', river: 'River' } as const;
const money = (n: number) => `$${n.toLocaleString()}`;

export const describeLog = (view: TableView): LogLine[] => {
  const hand = view.hand;
  if (!hand) return [];
  const lines: LogLine[] = [];
  let street: string | null = null;
  for (const e of hand.log) {
    if (e.street !== street) {
      street = e.street;
      lines.push({ kind: 'street', text: STREET[e.street] });
    }
    const isYou = view.you?.seat === e.seat;
    const who = isYou ? 'You' : (view.seats[e.seat]?.nickname ?? 'A player who left');
    const verb =
      e.type === 'post'
        ? `posted ${money(e.added)}`
        : e.type === 'fold'
          ? 'folded'
          : e.type === 'check'
            ? 'checked'
            : e.type === 'call'
              ? `called ${money(e.added)}`
              : e.toCall === 0 && e.betTo === e.added
                ? `bet ${money(e.betTo)}`
                : `raised to ${money(e.betTo)}`;
    const auto = e.auto && e.type !== 'post' ? ' (out of time)' : '';
    lines.push({ kind: 'action', text: `${who} ${verb}${auto}` });
  }
  return lines;
};
