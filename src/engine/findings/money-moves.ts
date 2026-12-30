import { addDays, daysBetween } from "../days";
import { lastFour, sameInstitution } from "../institutions";
import { interestSinceOpening } from "../interest";
import { rupees } from "../money";
import { insurerKey, insurerName, isLifeInsurer, payeeKey } from "../narration";
import type { Day, Family, Finding, LinkedAccount, Txn, Verdict } from "../types";
import { groupBy } from "./accounts";

/** Days a new life policy can usually be cancelled in, counted here from the payment to stay on the safe side. */
const CANCEL_DAYS = 30;
const LARGE = 25_000_00;
/** A yearly renewal needs more than a year of history to be recognised. */
const FULL_YEAR = 395;
const ESTABLISHED = 180;

interface Seen extends Txn { account: LinkedAccount }

const similar = (a: number, b: number) => Math.abs(Math.abs(a) - Math.abs(b)) <= Math.abs(b) * 0.25;

export function findOddMoneyMoves(family: Family, personId: string): Finding[] {
  const mine = family.accounts.filter((a) => a.holderIds.includes(personId));
  const banks = mine.filter((a) => a.kind === "savings");
  const txns: Seen[] = banks.flatMap((account) => (account.txns ?? []).map((t) => ({ ...t, account }))).sort((a, b) => (a.date < b.date ? -1 : 1));
  const lastSeen = banks.map((a) => a.coverage?.to ?? "").sort().at(-1) ?? "";
  const firstSeen = (a: LinkedAccount): Day => a.coverage?.from ?? "9999-12-31";

  const make = (f: Omit<Finding, "personId" | "kind">): Finding => ({ ...f, id: `${personId}:money:${f.id}`, personId, kind: "money_move" });
  const handledInsurers = new Set<string>();
  /** One credit can be the proceeds of one deposit only. */
  const claimed = new Set<string>();

  /** Is this the first time money goes to this insurer? */
  function newPolicy(pay: Seen, after?: { deposit: LinkedAccount; arrived: number }): Finding {
    const key = insurerKey(pay.narration);
    handledInsurers.add(key);
    const before = txns.filter((t) => isLifeInsurer(t) && insurerKey(t.narration) === key && t.date < pay.date);
    const renewal = before.some((t) => daysBetween(t.date, pay.date) >= 20 && similar(t.amount, pay.amount));
    const history = daysBetween(firstSeen(pay.account), pay.date);
    const verdict: Verdict = renewal ? "explained" : before.length || history < FULL_YEAR ? "cannot_tell" : "look";
    return make({
      id: `policy:${key}:${pay.date}`, verdict, institution: insurerName(pay.narration), amount: -pay.amount,
      title:
        verdict === "explained" ? `Payment to ${insurerName(pay.narration)} matches an earlier one`
        : after ? `Your deposit money went to ${insurerName(pay.narration)}, a life insurer` : `A first payment to ${insurerName(pay.narration)}, a life insurer`,
      why:
        verdict === "explained" ? "You have paid this insurer a similar amount before."
        : before.length ? "You have paid this insurer before, but a different amount. It may be a second policy."
        : verdict === "cannot_tell" ? "Your linked history is shorter than a year, so this could be a yearly renewal."
        : `Nothing went to this insurer in the ${Math.floor(history / 30)} months before. It looks new, not a renewal.`,
      evidence: [
        after
          ? { record: "accounts", says: `Your deposit ended on ${after.deposit.closedOn ?? after.deposit.maturesOn} and paid out`, amount: after.arrived }
          : { record: "accounts", says: "Earlier payments to this insurer", amount: before.length ? -before.at(-1)!.amount : undefined },
        { record: "accounts", says: `Paid on ${pay.date}: ${pay.narration}`, amount: -pay.amount },
      ],
      tested: [
        { reason: "A renewal of a policy you already pay for", fits: renewal || (history < FULL_YEAR ? "unknown" : false) },
      ],
      actBy: verdict === "explained" ? undefined : addDays(pay.date, CANCEL_DAYS),
    });
  }

  const findings: Finding[] = [];
  for (const d of mine.filter((a) => a.kind === "deposit" && a.holderIds.includes(personId))) {
    const end = d.closedOn ?? d.maturesOn;
    if (!d.principal || !d.openedOn || !end || !lastSeen || (!d.closedOn && end > lastSeen)) continue;
    if (!banks.some((a) => firstSeen(a) <= end)) continue;

    const interest = interestSinceOpening(d, Number(end.slice(0, 4)));
    const full = d.principal + interest;
    const fits = (amount: number) => amount >= full - interest * 0.35 - 500_00 && amount <= full * 1.01;
    const inWindow = txns.filter((t) => t.amount > 0 && !claimed.has(t.id) && daysBetween(end, t.date) >= -1 && daysBetween(end, t.date) <= 7);
    // Banks sometimes pay principal and interest as two entries.
    const parts = inWindow.flatMap((a, i) => inWindow.slice(i + 1).map((b) => ({ a, b }))).find(({ a, b }) => a.account.id === b.account.id && fits(a.amount + b.amount) && Math.max(a.amount, b.amount) >= d.principal! * 0.98);
    const arrived: Seen | undefined = inWindow.find((t) => fits(t.amount)) ?? (parts && { ...parts.a, amount: parts.a.amount + parts.b.amount, date: parts.b.date });
    for (const t of arrived ? (parts && !inWindow.some((t) => fits(t.amount)) ? [parts.a, parts.b] : [arrived]) : []) claimed.add(t.id);
    const renewed = mine.find((a) => a.id !== d.id && a.kind === "deposit" && a.openedOn && sameInstitution(a.institution, d.institution) && a.principal! >= d.principal! * 0.9 && a.principal! <= full * 1.05 && daysBetween(end, a.openedOn) >= -1 && daysBetween(end, a.openedOn) <= 21);
    const ends = lastFour(d.number);
    const name = `${d.institution} deposit${ends ? ` ending ${ends}` : ""}`;
    const source = { record: "accounts" as const, says: `${name} matured on ${end}`, amount: full };
    // Every own account has to be visible for that week. Money may have reached the one that is not.
    const covered = banks.every((a) => a.coverage && a.coverage.from <= end && a.coverage.to >= addDays(end, 7));

    if (!arrived) {
      const verdict: Verdict = renewed ? "explained" : covered ? "look" : "cannot_tell";
      findings.push(make({
        id: `maturity:${d.id}`, verdict, institution: d.institution, amount: full,
        title: renewed ? `${name} was renewed` : `Money from your ${name} is not seen anywhere`,
        why:
          renewed ? "A new deposit of similar size opened when this one ended."
          : covered ? `About ${rupees(full)} should have arrived in a linked account within a week. It did not.`
          : "Your bank history does not cover the days when the money should have arrived.",
        evidence: [source, { record: "accounts", says: renewed ? "New deposit opened" : "Money received in linked accounts", amount: renewed?.principal }],
        tested: [
          { reason: "Renewed into a new deposit", fits: !!renewed },
          { reason: "Paid into a bank account that is not linked", fits: renewed ? false : "unknown" },
        ],
      }));
      continue;
    }

    const enough = -Math.max(LARGE, arrived.amount * 0.5);
    const out = txns.filter((t) => t.account.id === arrived.account.id && t.amount < 0 && t.date >= arrived.date && daysBetween(arrived.date, t.date) <= 21);
    // Large sums often leave in parts, because banks limit one transfer.
    const inParts = [...groupBy(out, (t) => payeeKey(t.narration)).values()].map((g) => ({ ...g[0], amount: g.reduce((s, t) => s + t.amount, 0) }));
    const next = out.find((t) => t.amount <= enough) ?? inParts.find((t) => t.amount <= enough);
    const explained = (why: string) =>
      findings.push(make({
        id: `maturity:${d.id}`, verdict: "explained", institution: d.institution, amount: arrived.amount,
        title: `${name} matches`, why,
        evidence: [source, { record: "accounts", says: `Received on ${arrived.date}`, amount: arrived.amount }], tested: [],
      }));

    if (renewed) explained("The money went into a new deposit.");
    else if (!next) explained("The money arrived and stayed in your account.");
    else if (isLifeInsurer(next)) findings.push(newPolicy(next, { deposit: d, arrived: arrived.amount }));
    else {
      const ownAccount = mine.some((a) => a.id !== next.account.id && a.kind !== "deposit" && (a.txns ?? []).some((t) => t.amount === -next.amount && Math.abs(daysBetween(next.date, t.date)) <= 3));
      const key = payeeKey(next.narration);
      const paidBefore = txns.some((t) => t.amount < 0 && t.date < next.date && payeeKey(t.narration) === key);
      if (ownAccount) explained("The money moved to another account you linked.");
      else if (paidBefore) explained("The money went to someone you have paid before.");
      else
        findings.push(make({
          id: `payee:${key}:${next.date}`, verdict: "cannot_tell", institution: next.narration, amount: -next.amount,
          title: "Do you know this payment from your deposit money?",
          why: "This person or company does not appear in your earlier payments.",
          evidence: [source, { record: "accounts", says: `Paid on ${next.date}: ${next.narration}`, amount: -next.amount }],
          tested: [{ reason: "Moved to another account you linked", fits: false }, { reason: "Someone you have paid before", fits: false }],
        }));
    }
  }

  for (const pay of txns.filter((t) => isLifeInsurer(t) && -t.amount >= LARGE)) {
    const key = insurerKey(pay.narration);
    if (handledInsurers.has(key)) continue;
    const first = txns.find((t) => isLifeInsurer(t) && insurerKey(t.narration) === key)!;
    handledInsurers.add(key);
    // Paid for a long time already: an ordinary policy.
    if (daysBetween(first.date, lastSeen) > ESTABLISHED) continue;
    findings.push(newPolicy(first.amount <= -LARGE ? first : pay));
  }
  return findings;
}
