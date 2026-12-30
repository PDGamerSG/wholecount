import type { Txn } from "./types";

/** What an entry says, without its id. Banks may leave ids out, repeat them or change them between fetches. */
export const entryKey = (t: Txn): string => `${t.date}|${t.amount}|${t.narration.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()}`;

export function countEntries(txns: Txn[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const t of txns) counts.set(entryKey(t), (counts.get(entryKey(t)) ?? 0) + 1);
  return counts;
}

/**
 * Joins two fetches of one account that may overlap. An entry seen twice in one fetch really happened twice,
 * so each entry is kept as often as the fetch that shows it most. Adding would double the overlap, and keeping
 * one of each would lose the second of two equal payments. Each fetch must cover whole days.
 */
export function mergeTxns(a: Txn[], b: Txn[]): Txn[] {
  const have = countEntries(a);
  const seen = new Map<string, number>();
  const extra = b.filter((t) => {
    const key = entryKey(t);
    const nth = (seen.get(key) ?? 0) + 1;
    seen.set(key, nth);
    return nth > (have.get(key) ?? 0);
  });
  return [...a, ...extra].sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0));
}
