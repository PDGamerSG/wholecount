import { countOnce } from "./count-once";
import { findForgottenAccounts } from "./findings/accounts";
import { findUnknownLoans } from "./findings/loans";
import { findOddMoneyMoves } from "./findings/money-moves";
import { findStoppedIncome } from "./findings/stopped-income";
import type { Family, Finding, FindingKind, Paise } from "./types";

/** What the owner said about a finding. */
export type Answer = "linked" | "closed" | "known" | "not_mine" | "not_sure" | "same" | "different";
/** With the amount it was given for, an answer lapses when the finding changes. */
export type Answers = Record<string, Answer | { answer: Answer; amount: Paise }>;
const SETTLES: ReadonlySet<Answer> = new Set(["linked", "closed", "known", "same", "different"]);

/** "agree" needs all three records. Fewer is "partly", so silence is never mistaken for safety. */
export type Status = "look" | "agree" | "partly" | "not_checked";

export interface CheckedFinding extends Finding { answer?: Answer }

export interface PersonResult {
  personId: string;
  status: Status;
  recordsAdded: number;
  toLookAt: number;
  findings: CheckedFinding[];
  hidden: boolean;
}

export interface FamilyResult {
  people: PersonResult[];
  linkedTotal: Paise;
  /** Left out of the total because the same account was added twice. */
  countedOnce: Paise;
  /** Still in the total, but may be a second copy. */
  maybeTwice: Paise;
}

const URGENCY: Record<FindingKind, number> = { loan: 0, money_move: 1, income: 2, account: 3, double: 4 };
const OPEN = { look: 0, cannot_tell: 1, explained: 2 };
export const isOpen = (f: CheckedFinding) => !!f.disputed || (f.verdict !== "explained" && !(f.answer && SETTLES.has(f.answer)));

/**
 * An answer or a share was given for one amount. It does not cover a clearly different one.
 * Which account it is does not depend on the balance, so those answers stay.
 */
const stillFits = (then: Paise | undefined, now: Paise) => then === undefined || Math.abs(now - then) <= Math.abs(then) * 0.1;
const answerTo = (f: Finding, answers: Answers): Answer | undefined => {
  const a = answers[f.id];
  return typeof a === "object" ? (f.kind === "double" || stillFits(a.amount, f.amount) ? a.answer : undefined) : a;
};

function rank(f: CheckedFinding): number {
  return (isOpen(f) ? OPEN[f.verdict] : 3) * 10 + URGENCY[f.kind];
}

export function checkFamily(added: Family, answers: Answers = {}): FamilyResult {
  const said = Object.fromEntries(Object.entries(answers).map(([k, a]) => [k, typeof a === "object" ? a.answer : a]));
  const { family, findings: doubles, countedOnce, maybeTwice } = countOnce(added, said);
  const people = family.people.filter((p) => !p.guardianId).map(({ id }): PersonResult => {
    const outside = family.outside[id] ?? {};
    const recordsAdded = [family.accounts.some((a) => a.holderIds.includes(id)), !!outside.tax, !!outside.credit].filter(Boolean).length;
    const findings = [...findUnknownLoans(family, id), ...findOddMoneyMoves(family, id), ...findStoppedIncome(family, id), ...findForgottenAccounts(family, id), ...doubles.filter((f) => f.personId === id)]
      .map((f): CheckedFinding => ({ ...f, answer: answerTo(f, answers) }))
      .sort((a, b) => rank(a) - rank(b) || b.amount - a.amount);
    const toLookAt = findings.filter(isOpen).length;
    const status: Status = toLookAt ? "look" : recordsAdded === 3 && !outside.tax?.incomplete ? "agree" : recordsAdded ? "partly" : "not_checked";
    return { personId: id, status, recordsAdded, toLookAt, findings, hidden: false };
  });
  return { people, linkedTotal: family.accounts.reduce((s, a) => s + a.balance, 0), countedOnce, maybeTwice };
}

export interface Share { findingId: string; withId: string; amount?: Paise }

/** A finding belongs to its owner. Everyone else sees a status and only what was shared with them. */
export function viewFor(viewerId: string, result: FamilyResult, shares: Share[]): FamilyResult {
  return {
    ...result,
    people: result.people.map((p) =>
      p.personId === viewerId
        ? p
        : { ...p, hidden: true, findings: p.findings.filter((f) => shares.some((s) => s.findingId === f.id && s.withId === viewerId && stillFits(s.amount, f.amount))) },
    ),
  };
}
