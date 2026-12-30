import { displayName } from "./institutions";
import { mentions, payeeKey } from "./narration";
import type { Loan, Txn } from "./types";

export type Repaid = "yes" | "maybe" | "no";

/** A standing instruction, or bank text that names an instalment. */
const INSTALMENT = /\b(ach|nach|ecs|si|emi|autopay|mandate|loan)\b/i;
const CARD = /\b(credit card|cards?|cc)\b/i;
/** Payments that carry a bank's name, or repeat every month, without repaying a loan. */
const OTHER = /\b(insurance|life|premium|mutual fund|mf|sip|rent|salary|school|fees?|maintenance|fd|rd|deposit)\b/i;

interface Stream { payee: string; narration: string; amount: number; months: number }

/** Payments to one payee, split where the amount jumps, so two instalments to one bank stay two streams. */
function streams(txns: Txn[]): Stream[] {
  const byPayee = new Map<string, Txn[]>();
  for (const t of txns) byPayee.set(payeeKey(t.narration), [...(byPayee.get(payeeKey(t.narration)) ?? []), t]);
  return [...byPayee].flatMap(([payee, all]) => {
    const sorted = [...all].sort((a, b) => b.amount - a.amount);
    const parts: Txn[][] = [];
    for (const t of sorted) {
      const last = parts.at(-1);
      if (last && -t.amount <= -last.at(-1)!.amount * 1.1) last.push(t);
      else parts.push([t]);
    }
    return parts.map((p) => ({ payee, narration: p[0].narration, amount: -p[Math.floor(p.length / 2)].amount, months: new Set(p.map((t) => t.date.slice(0, 7))).size }));
  });
}

/** How well a stream of payments fits a loan. Zero is no fit. */
function fit(loan: Loan, s: Stream): { repaid: Repaid; strength: number } {
  const none = { repaid: "no" as const, strength: 0 };
  const named = mentions(s.narration, loan.lender);
  if (loan.type === "card") return named && !/\b(loan|emi)\b/i.test(s.narration) && !OTHER.test(s.narration) ? { repaid: "yes", strength: 3 } : none;
  if (OTHER.test(s.narration) || (CARD.test(s.narration) && !CARD.test(loan.lender))) return none;

  const off = loan.emi ? Math.abs(s.amount - loan.emi) / loan.emi : undefined;
  const instalment = INSTALMENT.test(s.narration);
  if (named) {
    if (off === undefined) return { repaid: instalment ? "yes" : "maybe", strength: 2 };
    // Rates change, so a named instalment may drift. A very different amount may be another loan.
    if (off <= 0.4 && (instalment || off <= 0.1)) return { repaid: "yes", strength: 3 - off };
    return { repaid: "maybe", strength: 0.5 };
  }
  // Collection agencies hide the lender's name. A mandate for about the EMI, month after month, is its repayment.
  if (off === undefined || s.months < 3) return none;
  if (instalment && off <= 0.1) return { repaid: "yes", strength: 2 - off };
  return s.amount === loan.emi ? { repaid: "maybe", strength: 0.4 } : none;
}

/** Decides for all of a person's loans together, because one payment cannot repay two of them. */
export function repayments(loans: Loan[], txns: Txn[]): Map<string, Repaid> {
  const result = new Map<string, Repaid>(loans.map((l) => [l.id, "no"]));
  const options = loans
    .flatMap((loan) => streams(txns.filter((t) => t.amount < 0 && t.date >= loan.openedOn)).map((s) => ({ loan, key: `${s.payee}|${Math.round(Math.log(s.amount) / Math.log(1.1))}`, ...fit(loan, s) })))
    .filter((o) => o.strength > 0)
    .sort((a, b) => b.strength - a.strength || (a.loan.id < b.loan.id ? -1 : 1));
  const taken = new Set<string>();
  for (const o of options) {
    if (result.get(o.loan.id) === "yes" || taken.has(o.key)) continue;
    if (o.repaid === "yes") taken.add(o.key);
    result.set(o.loan.id, o.repaid);
  }
  return result;
}

/** What the credit report says about this loan, without turning a limit into a debt. */
export function reportSays(loan: Loan): { says: string; amount: number } {
  const lender = displayName(loan.lender);
  if (loan.outstanding > 0) return { says: `Credit report: you owe ${lender}`, amount: loan.outstanding };
  if (loan.type === "card") return { says: `Credit report: ${lender} gave you a card with this limit, and nothing is owed`, amount: loan.sanctioned };
  return { says: `Credit report: ${lender} lent you this, and nothing is owed now`, amount: loan.sanctioned };
}
