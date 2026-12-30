import { displayName, institutionKey, lastFour } from "./institutions";
import { groupBy } from "./findings/accounts";
import { byAccount, reportedOnce } from "./rows";
import type { Paise, TaxRow, TaxStatement } from "./types";

export interface PlaceToLink {
  name: string;
  kind: "deposit" | "savings" | "demat";
  numberEnds?: string;
  detail: string;
  income: Paise;
}

/** For a new user: every place the tax statement shows, so they know what to link first. */
export function startHere(statement: TaxStatement): PlaceToLink[] {
  const of = (c: TaxRow["category"]) => statement.rows.filter((r) => r.category === c);
  const places: PlaceToLink[] = [];
  for (const group of groupBy(of("deposit_interest"), (r) => institutionKey(r.reporter)).values())
    places.push({ name: displayName(group[0].reporter), kind: "deposit", detail: "Fixed or recurring deposits", income: reportedOnce(group) });
  for (const group of byAccount(of("savings_interest")))
    places.push({ name: displayName(group[0].reporter), kind: "savings", numberEnds: lastFour(group[0].accountNumber) || undefined, detail: "Savings account", income: reportedOnce(group) });
  for (const ends of byAccount(of("securities_trade")).map((g) => lastFour(g[0].accountNumber)))
    places.push({ name: "Demat account", kind: "demat", numberEnds: ends || undefined, detail: "Shares or funds were traded here", income: 0 });
  const dividends = [...groupBy(of("dividend"), (r) => institutionKey(r.reporter)).values()];
  if (dividends.length)
    places.push({ name: "Shares paying dividends", kind: "demat", detail: dividends.map((g) => displayName(g[0].reporter)).join(", "), income: dividends.reduce((s, g) => s + reportedOnce(g), 0) });
  const order = { deposit: 0, savings: 0, demat: 1 };
  return places.sort((a, b) => order[a.kind] - order[b.kind] || b.income - a.income);
}
