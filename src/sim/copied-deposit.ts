import { checkFamily } from "@/engine/check";
import { findForgottenAccounts } from "@/engine/findings/accounts";
import { sameInstitution } from "@/engine/institutions";
import type { Family, Finding, LinkedAccount } from "@/engine/types";
import { makeOutsideFamily } from "@/outside/families";

/**
 * Does a copied deposit hide a missing one? Takes every outside family with a hidden deposit at a bank that is already
 * linked, adds a second copy of one deposit the person did link there, and checks with and without counting once.
 */
/** How the second copy differs from the first. */
export type Copy = "exact" | "masked number, other holder first" | "no start date" | "different terms";

export interface CopiedDeposit { cases: number; askedAboutCopy: number; totalsRight: number; alone: Tally; copied: Tally; countedOnce: Tally }
export interface Tally { alert: number; question: number; explainedAway: number }

const DEPOSIT = "deposit at a linked bank";

function copyOf(a: LinkedAccount, kind: Copy, other?: string): LinkedAccount {
  const copy: LinkedAccount = { ...a, id: `${a.id}-copy` };
  if (kind === "masked number, other holder first") return { ...copy, number: `XX${a.number!.slice(-4)}`, holderIds: other ? [other, ...a.holderIds] : [...a.holderIds].reverse() };
  if (kind === "no start date") return { ...copy, openedOn: undefined };
  if (kind === "different terms") return { ...copy, ratePct: a.ratePct! + 0.5 };
  return copy;
}

export function copiedDeposit(kind: Copy = "exact", families = 100): CopiedDeposit {
  const empty = (): Tally => ({ alert: 0, question: 0, explainedAway: 0 });
  const r: CopiedDeposit = { cases: 0, askedAboutCopy: 0, totalsRight: 0, alone: empty(), copied: empty(), countedOnce: empty() };
  for (let seed = 1; seed <= families; seed++) {
    const { family, problems, trueTotal } = makeOutsideFamily(seed);
    for (const p of problems.filter((x) => x.what === DEPOSIT)) {
      const about = (f: Finding) => f.id.includes(":deposit:") && sameInstitution(f.institution, p.institution);
      const note = (t: Tally, f?: Finding) => void (f?.verdict === "look" ? t.alert++ : f?.verdict === "cannot_tell" ? t.question++ : t.explainedAway++);
      const uncounted = (fam: Family) => findForgottenAccounts(fam, p.personId).find(about);

      // The person's own deposit there that was open for the whole tax year, or else the largest.
      const own = family.accounts.filter((a) => a.kind === "deposit" && !a.closedOn && a.holderIds.includes(p.personId) && sameInstitution(a.institution, p.institution));
      const pick = own.sort((a, b) => Number(b.openedOn! <= "2025-04-01") - Number(a.openedOn! <= "2025-04-01") || b.principal! - a.principal! || a.id.localeCompare(b.id))[0];
      if (!pick) continue;
      const other = family.people.find((x) => !x.guardianId && !pick.holderIds.includes(x.id))?.id;
      const copy = copyOf(pick, kind, other);
      const twice: Family = { ...family, accounts: [...family.accounts, copy] };

      r.cases++;
      note(r.alone, uncounted(family));
      note(r.copied, uncounted(twice));
      const checked = checkFamily(twice);
      const theirs = checked.people.find((x) => x.personId === p.personId)!.findings;
      note(r.countedOnce, theirs.find(about));
      if (checked.linkedTotal === trueTotal) r.totalsRight++;
      if (theirs.some((f) => f.kind === "double" && f.verdict === "cannot_tell" && f.id.includes(pick.id))) r.askedAboutCopy++;
    }
  }
  return r;
}
