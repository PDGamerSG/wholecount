import { institutionKey, sameAccountNumber, sameInstitution, visibleDigits } from "./institutions";
import { countEntries } from "./merge-history";
import type { LinkedAccount } from "./types";

export type Same = "yes" | "no" | "unknown";

/** Four digits can match by chance. This many cannot, for practical purposes. */
const LONG_NUMBER = 8;
/** Same bank, same last four digits and this many entries with the same day, amount and text. */
const ENOUGH_ENTRIES = 3;

/** Compares bank entries only on days both fetches cover. */
function sameEntries(a: LinkedAccount, b: LinkedAccount): Same {
  if (!a.coverage || !b.coverage) return "unknown";
  const from = a.coverage.from > b.coverage.from ? a.coverage.from : b.coverage.from;
  const to = a.coverage.to < b.coverage.to ? a.coverage.to : b.coverage.to;
  const within = (x: LinkedAccount) => (x.txns ?? []).filter((t) => t.date >= from && t.date <= to);
  const [mine, theirs] = [within(a), within(b)];
  const most = Math.max(mine.length, theirs.length);
  if (most < ENOUGH_ENTRIES) return "unknown";
  const other = countEntries(theirs);
  let shared = 0;
  for (const [key, n] of countEntries(mine)) shared += Math.min(n, other.get(key) ?? 0);
  return shared / most >= 0.9 ? "yes" : shared / most <= 0.5 ? "no" : "unknown";
}

function sameHoldings(a: LinkedAccount, b: LinkedAccount): Same {
  if (!a.holdings?.length || !b.holdings?.length) return "unknown";
  const [x, y] = [a, b].map((h) => new Set(h.holdings!.map(institutionKey)));
  const shared = [...x].filter((h) => y.has(h)).length;
  return shared === 0 ? "no" : shared === x.size && shared === y.size ? "yes" : "unknown";
}

/** Are two linked records the same real account? "unknown" means ask, never guess. */
export function sameAccount(a: LinkedAccount, b: LinkedAccount): Same {
  if (a.kind !== b.kind || !sameInstitution(a.institution, b.institution)) return "no";
  const number = sameAccountNumber(a.number, b.number);
  if (number === "no") return "no";
  // The reference the source itself gave this account. It counts only inside one bank, and never against the number.
  if (a.id === b.id) return "yes";

  if (a.kind === "deposit") {
    const facts = [[a.principal, b.principal], [a.openedOn, b.openedOn]];
    if (facts.some(([x, y]) => x !== undefined && y !== undefined && x !== y)) return "no";
    // Changed terms can be a renewal of this deposit or another deposit. Only the holder knows.
    const terms = [[a.ratePct, b.ratePct], [a.maturesOn, b.maturesOn]];
    if (terms.some(([x, y]) => x !== undefined && y !== undefined && x !== y)) return "unknown";
    return number === "yes" && facts.every(([x, y]) => x !== undefined && y !== undefined) ? "yes" : "unknown";
  }
  const long = number === "yes" && Math.min(visibleDigits(a.number), visibleDigits(b.number)) >= LONG_NUMBER;
  if (long) return "yes";
  const contents = a.kind === "savings" ? sameEntries(a, b) : sameHoldings(a, b);
  // Matching contents without any number is strong but not proof: two people can hold the same shares.
  return number === "yes" ? contents : contents === "no" ? "no" : "unknown";
}
