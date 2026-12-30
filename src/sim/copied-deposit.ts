import { checkFamily } from "@/engine/check";
import { findForgottenAccounts } from "@/engine/findings/accounts";
import { sameInstitution } from "@/engine/institutions";
import type { Family, Finding, LinkedAccount } from "@/engine/types";
import { makeOutsideFamily } from "@/outside/families";

/**
 * Does a copied deposit hide a missing one? Takes every outside family with a hidden deposit at a bank that is already
 * linked, adds a second copy of one deposit the person did link there, and checks with and without counting once.
 */
export interface CopiedDeposit { cases: number; alone: Tally; copied: Tally; countedOnce: Tally }
export interface Tally { alert: number; question: number; explainedAway: number }

const DEPOSIT = "deposit at a linked bank";

export function copiedDeposit(families = 100): CopiedDeposit {
  const empty = (): Tally => ({ alert: 0, question: 0, explainedAway: 0 });
  const r: CopiedDeposit = { cases: 0, alone: empty(), copied: empty(), countedOnce: empty() };
  for (let seed = 1; seed <= families; seed++) {
    const { family, problems } = makeOutsideFamily(seed);
    for (const p of problems.filter((x) => x.what === DEPOSIT)) {
      const about = (f: Finding) => f.id.includes(":deposit:") && sameInstitution(f.institution, p.institution);
      const note = (t: Tally, f?: Finding) => void (f?.verdict === "look" ? t.alert++ : f?.verdict === "cannot_tell" ? t.question++ : t.explainedAway++);
      const uncounted = (fam: Family) => findForgottenAccounts(fam, p.personId).find(about);

      // The person's own deposit there that was open for the whole tax year, or else the largest.
      const own = family.accounts.filter((a) => a.kind === "deposit" && !a.closedOn && a.holderIds.includes(p.personId) && sameInstitution(a.institution, p.institution));
      const pick = own.sort((a, b) => Number(b.openedOn! <= "2025-04-01") - Number(a.openedOn! <= "2025-04-01") || b.principal! - a.principal! || a.id.localeCompare(b.id))[0];
      if (!pick) continue;
      const copy: LinkedAccount = { ...pick, id: `${pick.id}-copy` };
      const twice: Family = { ...family, accounts: [...family.accounts, copy] };

      r.cases++;
      note(r.alone, uncounted(family));
      note(r.copied, uncounted(twice));
      note(r.countedOnce, checkFamily(twice).people.find((x) => x.personId === p.personId)!.findings.find(about));
    }
  }
  return r;
}
