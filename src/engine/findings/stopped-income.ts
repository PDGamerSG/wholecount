import { addDays, daysBetween, longDay } from "../days";
import { lastFour, sameInstitution } from "../institutions";
import { payeeKey } from "../narration";
import type { Family, Finding, LinkedAccount, Paise, Txn, Verdict } from "../types";
import { findForgottenAccounts, groupBy } from "./accounts";

/** Income a family relies on without watching it. Salary is left out: its owner already knows. */
const KINDS = [
  { key: "pension", name: "pension", text: /\bpension|\bannuity|\bcppc\b|\bppo\b|\bpen (cr|credit)\b/i },
  { key: "rent", name: "rent", text: /\brent\b/i },
  { key: "interest", name: "deposit interest", text: /\b(fd|td|deposit|scss|mis)\b.*\bint(erest)?\b|\bint(erest)?\b.*\b(fd|td|deposit|scss|mis)\b/i },
] as const;
type Kind = (typeof KINDS)[number];

/** Days between payments, how many make a habit, and how late is late. */
const RHYTHMS = [
  { name: "every month", min: 26, max: 35, need: 6, grace: 15 },
  { name: "every three months", min: 84, max: 98, need: 4, grace: 30 },
] as const;
const OLD_NEWS = 365;

const middle = (n: number[]) => [...n].sort((a, b) => a - b)[Math.floor(n.length / 2)];

interface Habit { kind: Kind; payer: string; account: LinkedAccount; last: Txn; usual: Paise; rhythm: (typeof RHYTHMS)[number]; due: string }

/**
 * Payments from one payer. A bank can describe the same payer in two ways, so texts with about the same amount
 * that never share a month are one payer. Two tenants paying the same rent do share months, so they stay apart.
 */
function payers(credits: Txn[]): Txn[][] {
  const month = (t: Txn) => t.date.slice(0, 7);
  const groups: Txn[][] = [];
  for (const g of groupBy(credits, (t) => payeeKey(t.narration)).values()) {
    const home = groups.find((h) => Math.abs(middle(h.map((t) => t.amount)) - middle(g.map((t) => t.amount))) <= middle(h.map((t) => t.amount)) * 0.1 && !h.some((t) => g.some((x) => month(x) === month(t))));
    if (home) home.push(...g);
    else groups.push([...g]);
  }
  return groups.map((g) => g.sort((a, b) => (a.date < b.date ? -1 : 1)));
}

function habits(account: LinkedAccount): Habit[] {
  const credits = (account.txns ?? []).filter((t) => t.amount > 0).sort((a, b) => (a.date < b.date ? -1 : 1));
  return KINDS.flatMap((kind) =>
    payers(credits.filter((t) => kind.text.test(t.narration))).flatMap((all): Habit[] => {
      // A token credit under the same text is not the income itself.
      const usual = middle(all.map((t) => t.amount));
      const group = all.filter((t) => t.amount >= usual * 0.5);
      const gaps = group.slice(1).map((t, i) => daysBetween(group[i].date, t.date));
      if (!gaps.length) return [];
      const step = middle(gaps);
      const rhythm = RHYTHMS.find((r) => step >= r.min && step <= r.max && group.length >= r.need && gaps.filter((g) => g >= r.min && g <= r.max).length >= gaps.length * 0.8);
      const last = group.at(-1)!;
      return rhythm ? [{ kind, payer: payeeKey(last.narration), account, last, usual, rhythm, due: addDays(last.date, step) }] : [];
    }),
  );
}

/** Pension, rent or interest that came like clockwork in this person's own accounts, and then did not. */
export function findStoppedIncome(family: Family, personId: string): Finding[] {
  const banks = family.accounts.filter((a) => a.kind === "savings" && a.holderIds.includes(personId));
  const credits = banks.flatMap((a) => a.txns ?? []).filter((t) => t.amount > 0);
  const notLinked = findForgottenAccounts(family, personId).find((f) => f.id.includes(":savings:") && f.verdict !== "explained");

  return banks.flatMap(habits).flatMap(({ kind, payer, account, last, usual, rhythm, due }): Finding[] => {
    const seenTo = account.coverage?.to;
    // The days when the next payment was due have to be visible.
    if (!seenTo || account.coverage!.from > addDays(last.date, 1) || seenTo < addDays(due, rhythm.grace) || daysBetween(last.date, seenTo) > OLD_NEWS) return [];

    // Income that was already coming beside this one is someone else's payment, not the same one moved.
    const beside = (t: Txn) => credits.some((c) => c.date <= last.date && payeeKey(c.narration) === payeeKey(t.narration) && (payeeKey(t.narration) !== payer || c.id === t.id));
    const moved = credits.find((t) => t.date > last.date && t.amount >= usual * 0.5 && !beside(t) && daysBetween(due, t.date) <= rhythm.grace + rhythm.max && kind.text.test(t.narration) && Math.abs(t.amount - usual) <= usual * 0.25);
    const there = kind.key === "interest" ? family.accounts.filter((d) => d.kind === "deposit" && d.holderIds.includes(personId) && sameInstitution(d.institution, account.institution)) : [];
    const justEnded = there.filter((d) => {
      const end = d.closedOn ?? d.maturesOn;
      return !!end && end >= last.date && end <= addDays(due, rhythm.grace);
    });
    // With several deposits at the bank, only the number in the bank text ties the interest to one of them.
    const ended = justEnded.some((d) => there.length === 1 || (lastFour(d.number) !== "" && last.narration.includes(lastFour(d.number))));
    const verdict: Verdict = moved || ended ? "explained" : notLinked || justEnded.length ? "cannot_tell" : "look";
    const What = kind.name[0].toUpperCase() + kind.name.slice(1);
    return [{
      id: `${personId}:income:${kind.key}:${account.id}:${payer}`, personId, kind: "income", verdict, institution: account.institution, amount: usual,
      title: verdict === "explained" ? `${What} changed for a reason` : `Your ${kind.name} has not arrived`,
      why:
        moved ? "It now arrives under another name or in another account you linked."
        : ended ? "The deposit that paid it has ended."
        : `It came ${rhythm.name} until ${longDay(last.date)}. ${notLinked ? `It may be going to your ${notLinked.institution} account, which is not linked.` : justEnded.length ? "One of your deposits at that bank ended, but we cannot tell whether it paid this interest." : "Nothing like it has come since."}`,
      evidence: [
        { record: "accounts", says: `Usually ${rhythm.name}`, amount: usual },
        { record: "accounts", says: verdict === "explained" ? "Accounted for" : `Received after ${longDay(last.date)}`, amount: moved?.amount },
      ],
      tested: [
        { reason: "It now arrives in another linked account or under another name", fits: !!moved },
        ...(kind.key === "interest" ? [{ reason: "The deposit that paid it has ended", fits: ended || (justEnded.length ? "unknown" as const : false) }] : []),
        { reason: "Paid into a bank account that is not linked", fits: moved || ended ? false : notLinked ? "unknown" as const : false },
      ],
    }];
  });
}
