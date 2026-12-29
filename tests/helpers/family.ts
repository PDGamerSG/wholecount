import type { Family, LinkedAccount, Loan, OutsideRecords, Person, TaxRow, Txn } from "@/engine/types";

export const RUPEE = 100;
export const LAKH = 100_000 * RUPEE;

export const people: Person[] = [
  { id: "me", name: "Asha", relation: "You" },
  { id: "dad", name: "Dad", relation: "Father" },
  { id: "mum", name: "Mum", relation: "Mother" },
  { id: "kid", name: "Kabir", relation: "Son", guardianId: "me" },
];

let n = 0;
const id = (p: string) => `${p}${++n}`;

export const deposit = (o: Partial<LinkedAccount> = {}): LinkedAccount => ({
  id: id("fd"), kind: "deposit", institution: "State Bank of India", number: "XXXXXX7702", holderIds: ["dad"],
  balance: 5.3 * LAKH, principal: 5 * LAKH, ratePct: 7, openedOn: "2025-04-01", maturesOn: "2027-04-01", ...o,
});
export const savings = (o: Partial<LinkedAccount> = {}): LinkedAccount => ({
  id: id("sb"), kind: "savings", institution: "HDFC Bank", number: "XXXXXXXXXX4821", holderIds: ["dad"], balance: LAKH,
  coverage: { from: "2025-04-01", to: "2026-12-20" }, txns: [], ...o,
});
export const demat = (o: Partial<LinkedAccount> = {}): LinkedAccount => ({
  id: id("dm"), kind: "demat", institution: "CDSL", number: "XXXXXXXXXXXX5678", holderIds: ["dad"], balance: LAKH, holdings: ["ITC Ltd"], ...o,
});
export const txn = (date: string, amount: number, narration: string): Txn => ({ id: id("x"), date, amount, narration });
export const row = (o: Partial<TaxRow>): TaxRow => ({
  id: id("t"), category: "deposit_interest", source: "report", reporter: "STATE BANK OF INDIA", amount: 0, ...o,
});
export const loan = (o: Partial<Loan> = {}): Loan => ({
  id: id("ln"), lender: "Quick Money Finance Ltd", type: "personal", openedOn: "2026-06-10", sanctioned: 3 * LAKH, outstanding: 2.6 * LAKH,
  emi: 11_200 * RUPEE, role: "borrower", ...o,
});

export const family = (accounts: LinkedAccount[], outside: Record<string, OutsideRecords> = {}): Family => ({ people, accounts, outside });
export const tax = (...rows: TaxRow[]): OutsideRecords => ({ tax: { startYear: 2025, rows } });
