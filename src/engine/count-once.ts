import { displayName, institutionKey, lastFour } from "./institutions";
import { mergeTxns } from "./merge-history";
import { sameAccount, type Same } from "./same-account";
import type { Family, Finding, LinkedAccount, Paise } from "./types";

type Answers = Record<string, string | undefined>;

export interface Counted {
  /** The family with each real account once. Every later check uses this. */
  family: Family;
  findings: Finding[];
  /** Balance left out because it was a second copy. */
  countedOnce: Paise;
  /** Balance that may be a second copy. It is still in the total. */
  maybeTwice: Paise;
}

const KIND = { savings: "account", deposit: "deposit", demat: "demat account", fund: "fund account" };

/** When a record was true. The newer copy wins. */
function asOf(a: LinkedAccount): number {
  const when = a.asOf ?? a.coverage?.to;
  if (!when) return 0;
  return Date.parse(when.length === 10 ? `${when}T23:59:59+05:30` : when);
}
/** Of two equally new copies the lower balance comes first, so the total is never overstated. */
const newerFirst = (a: LinkedAccount, b: LinkedAccount) => asOf(b) - asOf(a) || a.balance - b.balance;

function joinCoverage(a: LinkedAccount, b: LinkedAccount): LinkedAccount["coverage"] {
  if (!a.coverage || !b.coverage) return a.coverage ?? b.coverage;
  // With a hole between the two, claiming the whole span would make silence look like proof.
  if (a.coverage.from > b.coverage.to || b.coverage.from > a.coverage.to) return a.coverage;
  return { from: a.coverage.from < b.coverage.from ? a.coverage.from : b.coverage.from, to: a.coverage.to > b.coverage.to ? a.coverage.to : b.coverage.to };
}

function merge(a: LinkedAccount, b: LinkedAccount): LinkedAccount {
  const [newer, older] = [a, b].sort(newerFirst);
  return {
    ...older, ...Object.fromEntries(Object.entries(newer).filter(([, v]) => v !== undefined)),
    id: [a.id, b.id].sort()[0],
    holderIds: [...new Set([...a.holderIds, ...b.holderIds])],
    ...(newer.coverage || older.coverage ? { coverage: joinCoverage(newer, older) } : {}),
    ...(newer.txns || older.txns ? { txns: mergeTxns(older.txns ?? [], newer.txns ?? []) } : {}),
  } as LinkedAccount;
}

/**
 * Finds accounts that were added more than once, by two holders or through two routes, and keeps one of each.
 * This runs before every other check: a deposit counted twice looks like it earned twice the interest,
 * which would hide a deposit nobody linked.
 */
export function countOnce(family: Family, answers: Answers = {}): Counted {
  const ownerOf = (id: string) => family.people.find((p) => p.id === id)?.guardianId ?? id;
  const ownersOf = (a: LinkedAccount) => [...new Set(a.holderIds.map(ownerOf))];
  /** Each owner's own copy names the question, so nobody learns another person's account. */
  const askedOf = (x: LinkedAccount, y: LinkedAccount) =>
    [...new Set([...ownersOf(x), ...ownersOf(y)])].map((personId) => ({ personId, own: ownersOf(y).includes(personId) ? y : x })).map((q) => ({ ...q, id: `${q.personId}:double:${q.own.id}` }));

  const decide = (x: LinkedAccount, y: LinkedAccount, natural: Same): Same => {
    const said = new Set(askedOf(x, y).map((q) => answers[q.id]).filter((s) => s === "same" || s === "different"));
    return said.size === 0 ? natural : said.size > 1 ? "unknown" : said.has("same") ? "yes" : "no";
  };

  // The same delivery received again is one record, before anything is counted.
  const received = new Map<string, LinkedAccount>();
  for (const a of [...family.accounts].sort(newerFirst)) {
    const key = [a.id, a.kind, institutionKey(a.institution), lastFour(a.number)].join("|");
    received.set(key, received.has(key) ? merge(received.get(key)!, a) : a);
  }
  const accounts = [...received.values()].sort((a, b) => newerFirst(a, b) || a.id.localeCompare(b.id));
  const pairs = accounts.flatMap((x, i) => accounts.slice(i + 1).map((y) => ({ x, y, natural: sameAccount(x, y) }))).filter((p) => p.natural !== "no");

  const now = pairs.map((p) => ({ ...p, now: decide(p.x, p.y, p.natural) }));
  const answerFor = (x: LinkedAccount, y: LinkedAccount) => now.find((p) => (p.x === x && p.y === y) || (p.x === y && p.y === x))?.now ?? "no";
  // One record can match two that certainly differ. Then it is not clear whose copy it is, so nothing is joined.
  const groups = connected(accounts, now.filter((p) => p.now === "yes")).flatMap((g) => (g.some((x, i) => g.slice(i + 1).some((y) => answerFor(x, y) === "no")) ? g.map((x) => [x]) : [g]));
  const merged = groups.map((g) => ({ ...g.reduce(merge) }));
  const place = new Map(groups.flatMap((g, i) => g.map((x) => [x, merged[i]] as const)));

  const findings = new Map<string, Finding>();
  for (const { x, y, natural } of pairs) {
    const joined = place.get(x) === place.get(y);
    for (const q of askedOf(x, y)) if (joined || !findings.has(q.id)) findings.set(q.id, describe(q.id, q.personId, q.own, joined, natural === "yes", joined && asOf(x) === asOf(y) && x.balance !== y.balance));
  }

  for (const { x, y } of pairs) {
    const asked = askedOf(x, y);
    const said = asked.map((q) => answers[q.id]);
    if (said.includes("same") && said.includes("different"))
      for (const q of asked) findings.set(q.id, { ...findings.get(q.id)!, verdict: "cannot_tell", disputed: true, why: "The holders of this account gave different answers, so both records stay in the total for now." });
  }

  // "The same" was said, but joining would also join two accounts that certainly differ.
  for (const { x, y, now: said } of now)
    if (said === "yes" && place.get(x) !== place.get(y))
      for (const q of askedOf(x, y).filter((q) => answers[q.id] === "same"))
        findings.set(q.id, { ...findings.get(q.id)!, verdict: "cannot_tell", disputed: true, why: "This record fits two different accounts, so it cannot be joined to both. Check the full account number on each statement." });

  const inDoubt = connected(merged, now.filter((p) => p.now !== "no").map((p) => ({ x: place.get(p.x)!, y: place.get(p.y)! })));
  // All but the newest of each doubtful group. Later checks must not lean on them.
  for (const g of inDoubt) for (const a of [...g].sort(newerFirst).slice(1)) a.maybeCopy = true;
  const sum = (as: LinkedAccount[]) => as.reduce((s, a) => s + a.balance, 0);
  const order = new Map(family.accounts.map((a, i) => [a.id, i]));
  return {
    family: { ...family, accounts: merged.sort((a, b) => order.get(a.id)! - order.get(b.id)!) },
    findings: [...findings.values()],
    countedOnce: sum(accounts) - sum(merged),
    maybeTwice: inDoubt.reduce((s, g) => s + sum(g) - [...g].sort(newerFirst)[0].balance, 0),
  };
}

/** Groups items that are joined directly or through others. */
function connected<T>(items: T[], links: { x: T; y: T }[]): T[][] {
  const group = new Map(items.map((i) => [i, [i]]));
  for (const { x, y } of links) {
    const [a, b] = [group.get(x)!, group.get(y)!];
    if (a === b) continue;
    a.push(...b);
    for (const i of b) group.set(i, a);
  }
  return [...new Set(group.values())].map((g) => items.filter((i) => g.includes(i)));
}

function describe(id: string, personId: string, own: LinkedAccount, sure: boolean, fits: boolean, undated: boolean): Finding {
  const bank = own.kind === "demat" || own.kind === "fund" ? own.institution : displayName(own.institution);
  const ends = lastFour(own.number);
  const name = `${bank} ${KIND[own.kind]}${ends ? ` ending ${ends}` : ""}`;
  const what = own.kind === "deposit" ? "number, amount and start date" : own.kind === "savings" ? "number and bank entries" : "number and holdings";
  return {
    id, personId, kind: "double", institution: bank, amount: own.balance,
    verdict: sure ? "explained" : "cannot_tell",
    title: sure ? `${name} is counted once` : `Is your ${name} a joint one?`,
    why: sure
      ? `It was added twice with the same ${what}, so the family total has it once.${undated ? " The two records show different balances and no dates, so the lower one is used." : ""}`
      : fits
        ? "It matches another record, but not clearly enough to join them. Both are in the total until you say."
        : "A record that looks like it was added twice. If it is the same account, the family total is too high.",
    evidence: [
      { record: "accounts", says: "The record you added", amount: own.balance },
      { record: "accounts", says: sure ? "A second copy, left out of the total" : "A second record that may be the same account" },
    ],
    tested: [
      { reason: "Two different accounts opened together", fits: sure ? false : "unknown" },
    ],
  };
}
