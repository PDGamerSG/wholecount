import { institutionKey, lastFour, sameAccountNumber, visibleDigits } from "./institutions";
import type { Paise, TaxRow } from "./types";

const sum = (rows: TaxRow[]) => rows.reduce((s, r) => s + r.amount, 0);

/**
 * Drops repeats inside one source. The bank files one yearly line per account, so an identical interest line is a copy.
 * Tax-deducted lines come every quarter and are often equal, so only the same line id counts as a copy there.
 */
export function withoutCopies(rows: TaxRow[]): TaxRow[] {
  const seen = new Set<string>();
  return rows.filter((r) => {
    const yearly = r.source === "report" && r.category.endsWith("_interest");
    const keys = [`id ${r.id}`, ...(yearly ? [`${r.category} ${institutionKey(r.reporter)} ${r.accountNumber ?? ""} ${r.amount}`] : [])];
    const copy = keys.some((k) => seen.has(k));
    keys.forEach((k) => seen.add(k));
    return !copy;
  });
}

/** Rows about one account together, whatever their order. Two full numbers with the same ending stay apart. */
export function byAccount(rows: TaxRow[]): TaxRow[][] {
  const groups: TaxRow[][] = [];
  for (const row of [...rows].sort((a, b) => visibleDigits(b.accountNumber) - visibleDigits(a.accountNumber) || (a.id < b.id ? -1 : 1))) {
    const home = groups.find(([first]) => institutionKey(first.reporter) === institutionKey(row.reporter) && (lastFour(row.accountNumber) ? sameAccountNumber(first.accountNumber, row.accountNumber) === "yes" : !lastFour(first.accountNumber)));
    if (home) home.push(row);
    else groups.push([row]);
  }
  return groups;
}

const larger = (rows: TaxRow[]) => Math.max(sum(rows.filter((r) => r.source === "report")), sum(rows.filter((r) => r.source === "tds")));

/**
 * The same income can be listed by the bank's report and again as tax deducted. The larger of the two is the real figure.
 * When every line carries an account number, this is done account by account.
 */
export function reportedOnce(all: TaxRow[]): Paise {
  const rows = withoutCopies(all);
  return rows.every((r) => lastFour(r.accountNumber)) ? byAccount(rows).reduce((s, g) => s + larger(g), 0) : larger(rows);
}
