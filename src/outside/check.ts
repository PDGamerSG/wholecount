import { strict as assert } from "node:assert";
import type { LinkedAccount, Txn } from "../engine/types";
import { makeOutsideFamily } from "./families";

const ids = new Set<string>();
const problems = new Map<string, number>();
const ordinary = new Map<string, number>();

function count(map: Map<string, number>, label: string) {
  map.set(label, (map.get(label) ?? 0) + 1);
}

function checkValues(value: unknown) {
  if (typeof value === "number") assert(Number.isFinite(value));
  if (!value || typeof value !== "object") return;
  if ("id" in value) {
    assert(typeof value.id === "string" && value.id.length);
    assert(!ids.has(value.id), `Repeated ID ${value.id}`);
    ids.add(value.id);
  }
  Object.values(value).forEach(checkValues);
}

function day(s: string) {
  assert.equal(new Date(s).toISOString().slice(0, 10), s);
  return s;
}

function money(n: number) {
  assert(Number.isSafeInteger(n) && n >= 0, `Invalid paise ${n}`);
}

function delta(txns: Txn[]) {
  return txns.reduce((sum, t) => sum + t.amount, 0);
}

// Recover the opening balance, replay daily balances and independently check
// every quarterly interest credit on the complete statement.
function checkStatement(a: LinkedAccount) {
  const { from, to } = a.coverage!;
  assert(day(from) <= day(to) && from >= "2025-04-01" && to <= "2026-12-20");
  const txns = a.txns!;
  let previous = from;
  let balance = a.balance - delta(txns);
  money(balance);
  let weighted = 0;
  let quarters = 0;
  for (const t of txns) {
    assert(previous <= day(t.date) && t.date <= to, t.id);
    assert(Number.isSafeInteger(t.amount) && t.amount !== 0 && t.narration);
    if (from === "2025-04-01") {
      weighted += balance * ((Date.parse(t.date) - Date.parse(previous)) / 86400000);
      if (t.narration.startsWith("INT.PD/")) {
        assert.equal(t.amount, Math.round((weighted + balance) / 365 / 40), t.id);
        weighted = -balance - t.amount; // next interest period begins tomorrow
        quarters++;
      }
    }
    balance += t.amount;
    money(balance);
    previous = t.date;
  }
  if (from === "2025-04-01") assert.equal(quarters, 6);
  assert.equal(balance, a.balance);
}

function checkCopy(live: LinkedAccount, copy: LinkedAccount) {
  const { from, to } = copy.coverage!;
  assert(live.coverage!.from < from && to < live.coverage!.to);
  const entries = (txns: Txn[]) => txns.map(t => [t.date, t.amount, t.narration]);
  assert(copy.txns!.length > 0);
  assert.deepEqual(entries(copy.txns!), entries(live.txns!.filter(t => from <= t.date && t.date <= to)));
  assert.notEqual(live.balance, copy.balance);
  assert.equal(copy.balance + delta(live.txns!.filter(t => t.date > to)), live.balance);
}

function check(seed: number) {
  const c = makeOutsideFamily(seed);
  assert.deepEqual(makeOutsideFamily(seed), c);
  checkValues(c);
  const { people, outside, accounts } = c.family;
  const adults = people.filter(p => !p.guardianId).map(p => p.id);
  assert(adults.length >= 2 && adults.length <= 5);
  assert.deepEqual(Object.keys(outside).sort(), [...adults].sort());
  for (const p of people) if (p.guardianId) assert(adults.includes(p.guardianId));
  const latest = new Map<string, LinkedAccount>();
  for (const a of accounts) {
    assert(a.holderIds.length && a.holderIds.every(id => people.some(p => p.id === id)));
    assert(/^X+\d{4}$/.test(a.number!));
    money(a.balance);
    if (a.kind === "deposit") {
      assert(day(a.openedOn!) < day(a.maturesOn!));
      money(a.principal!);
      assert(a.ratePct! > 0);
      if (a.closedOn) {
        assert(a.openedOn! < day(a.closedOn) && a.closedOn <= a.maturesOn! && a.closedOn <= "2026-12-20");
        assert.equal(a.balance, 0);
      } else {
        assert(a.balance >= a.principal! && a.maturesOn! > "2026-12-20");
      }
    }
    if (a.kind === "savings") checkStatement(a);
    // The generator reserves a distinct number for each actual account.
    const prior = latest.get(a.number!);
    if (!prior) {
      latest.set(a.number!, a);
    } else {
      assert(a.kind === "savings" && prior.kind === a.kind && prior.institution === a.institution);
      const [live, copy] = a.coverage!.to > prior.coverage!.to ? [a, prior] : [prior, a];
      checkCopy(live, copy);
      latest.set(a.number!, live);
    }
  }
  assert.equal(latest.size, accounts.length - 1);
  assert.equal([...latest.values()].reduce((sum, a) => sum + a.balance, 0), c.trueTotal);
  for (const { tax, credit } of Object.values(outside)) {
    assert.equal(tax!.startYear, 2025);
    for (const row of tax!.rows) money(row.amount);
    let previous = "";
    for (const loan of credit!.loans) {
      assert(previous <= day(loan.openedOn) && loan.openedOn <= day(credit!.asOf));
      previous = loan.openedOn;
      if (loan.closedOn) assert(loan.openedOn <= day(loan.closedOn) && loan.closedOn <= credit!.asOf);
      money(loan.sanctioned);
      money(loan.outstanding);
      assert(loan.outstanding <= loan.sanctioned);
      if (loan.emi !== undefined) money(loan.emi);
    }
  }
  assert(c.problems.length >= 3 && c.problems.length <= 5);
  for (const p of c.problems) {
    assert(adults.includes(p.personId) && p.institution && p.what);
    if (p.amount !== undefined) money(p.amount);
    if (p.ends !== undefined) assert(/^\d{4}$/.test(p.ends));
    count(problems, p.what);
  }
  for (const label of c.ordinary) count(ordinary, label);
}

for (let seed = 1; seed <= 100; seed++) check(seed);
console.log("Checked seeds 1..100");
console.log("Problems", Object.fromEntries([...problems].sort()));
console.log("Ordinary", Object.fromEntries([...ordinary].sort()));
