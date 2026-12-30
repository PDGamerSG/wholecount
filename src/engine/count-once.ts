import { displayName, lastFour } from "./institutions";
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

/** The day a record was true. The newer copy wins. */
const asOf = (a: LinkedAccount) => a.asOf ?? a.coverage?.to ?? "";
const newerFirst = (a: LinkedAccount, b: LinkedAccount) => asOf(b).localeCompare(asOf(a)) || b.balance - a.balance;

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
    id: a.id,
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

  const groups: { merged: LinkedAccount; copies: LinkedAccount[] }[] = [];
  const findings = new Map<string, Finding>();
  let countedOnce = 0;
  let maybeTwice = 0;

  for (const account of family.accounts) {
    const pairs = groups.flatMap((g) => g.copies.map((copy) => ({ g, copy, natural: sameAccount(copy, account) }))).filter((p) => p.natural !== "no").map((p) => ({ ...p, now: decide(p.copy, account, p.natural) }));
    const best = pairs.find((p) => p.now === "yes") ?? pairs.find((p) => p.now === "unknown") ?? pairs[0];

    if (best) for (const q of askedOf(best.copy, account)) findings.set(q.id, describe(q.id, q.personId, q.own, best.natural));

    if (best?.now === "yes") {
      const before = best.g.merged.balance + account.balance;
      best.g.merged = merge(best.g.merged, account);
      best.g.copies.push(account);
      countedOnce += before - best.g.merged.balance;
      continue;
    }
    if (best?.now === "unknown") maybeTwice += [best.copy, account].sort(newerFirst)[1].balance;
    groups.push({ merged: account, copies: [account] });
  }
  return { family: { ...family, accounts: groups.map((g) => g.merged) }, findings: [...findings.values()], countedOnce, maybeTwice };
}

function describe(id: string, personId: string, own: LinkedAccount, natural: Same): Finding {
  const bank = own.kind === "demat" || own.kind === "fund" ? own.institution : displayName(own.institution);
  const ends = lastFour(own.number);
  const name = `${bank} ${KIND[own.kind]}${ends ? ` ending ${ends}` : ""}`;
  const sure = natural === "yes";
  const what = own.kind === "deposit" ? "number, amount and start date" : own.kind === "savings" ? "number and bank entries" : "number and holdings";
  return {
    id, personId, kind: "double", institution: bank, amount: own.balance,
    verdict: sure ? "explained" : "cannot_tell",
    title: sure ? `${name} is counted once` : `Is your ${name} a joint one?`,
    why: sure
      ? `It was added twice with the same ${what}, so the family total has it once.`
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
