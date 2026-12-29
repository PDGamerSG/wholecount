import { institutionKey, lastFour } from "@/engine/institutions";
import { insurerKey, isLifeInsurer, mentions } from "@/engine/narration";
import type { Method, Raised } from "./score";

/**
 * What a team would reasonably write first: one rule per problem, one record at a time.
 * It gets the same name matching as the engine, so the comparison is about the checking, not the spelling.
 */
export const simpleRules: Method = ({ family }) => {
  const raised: Raised[] = [];
  for (const { id } of family.people.filter((p) => !p.guardianId)) {
    const mine = family.accounts.filter((a) => a.holderIds.includes(id));
    const banks = new Set(mine.map((a) => institutionKey(a.institution)));
    const held = new Set(mine.flatMap((a) => a.holdings ?? []).map(institutionKey));
    const seen = new Set<string>();
    const add = (r: string, kind: Raised["kind"]) => { if (!seen.has(r)) { seen.add(r); raised.push({ personId: id, id: `${id}:${kind}:${r}`, kind, sure: true }); } };

    for (const row of family.outside[id]?.tax?.rows ?? []) {
      const key = institutionKey(row.reporter);
      if (row.category === "deposit_interest" && !banks.has(key)) add(`deposit:${key}`, "account");
      if (row.category === "savings_interest" && !banks.has(key)) add(`savings:${key}:${lastFour(row.accountNumber)}`, "account");
      if (row.category === "securities_trade" && !mine.some((a) => a.kind === "demat")) add(`demat:${lastFour(row.accountNumber)}`, "account");
      if (row.category === "dividend" && !held.has(key)) add("dividend:unmatched", "account");
    }
    const txns = mine.flatMap((a) => a.txns ?? []);
    for (const loan of family.outside[id]?.credit?.loans ?? [])
      if (!txns.some((t) => mentions(t.narration, loan.lender))) add(`loan:${loan.id}`, "loan");
    for (const t of txns) if (isLifeInsurer(t) && -t.amount >= 25_000_00) add(`policy:${insurerKey(t.narration)}`, "money_move");
    for (const d of mine.filter((a) => a.kind === "deposit" && a.closedOn && a.closedOn > "2026-01-01"))
      if (!txns.some((t) => t.amount >= d.principal! && t.date >= d.closedOn!)) add(`maturity:${d.id}`, "money_move");
  }
  return raised;
};
