import type { Family, LinkedAccount, Txn } from "@/engine/types";

/** A made-up family for the demo. No real person or account is shown. The lender and the insurer in the findings do not exist. */

export const TODAY = "2026-12-29";
const R = 100;
const HISTORY = { from: "2025-04-01", to: "2026-12-28" };

let n = 0;
const txn = (date: string, rupees: number, narration: string): Txn => ({ id: `x${++n}`, date, amount: rupees * R, narration });
const monthly = (from: string, count: number, rupees: number, narration: string): Txn[] =>
  Array.from({ length: count }, (_, i) => {
    const [y, m, d] = from.split("-").map(Number);
    return txn(new Date(Date.UTC(y, m - 1 + i, d)).toISOString().slice(0, 10), rupees, narration);
  });
const byDate = (...t: Txn[][]) => t.flat().sort((a, b) => (a.date < b.date ? -1 : 1));

const accounts: LinkedAccount[] = [
  { id: "asha-hdfc", kind: "savings", institution: "HDFC Bank", number: "XXXXXXXXXX4821", holderIds: ["asha"], balance: 384_000 * R, coverage: HISTORY, txns: byDate(monthly("2025-04-01", 21, 185_000, "SALARY CREDIT"), monthly("2025-04-05", 21, -46_300, "ACH D- HDFC BANK LTD HOME LOAN")) },
  { id: "asha-demat", kind: "demat", institution: "CDSL", number: "XXXXXXXXXXXX5678", holderIds: ["asha"], balance: 6_240_000 * R, holdings: ["Infosys", "ITC Ltd"] },
  { id: "asha-fund", kind: "fund", institution: "Mutual funds", number: "XXXX2210", holderIds: ["asha"], balance: 3_915_000 * R, holdings: [] },
  { id: "kabir-fd", kind: "deposit", institution: "State Bank of India", number: "XXXXXXX0193", holderIds: ["kabir"], balance: 221_000 * R, principal: 200_000 * R, ratePct: 6.8, openedOn: "2025-05-10", maturesOn: "2030-05-10" },
  { id: "dad-icici", kind: "savings", institution: "ICICI Bank", number: "XXXXXXXX9034", holderIds: ["dad"], balance: 512_000 * R, coverage: HISTORY, txns: byDate(monthly("2025-04-01", 21, 62_000, "PENSION CREDIT"), monthly("2025-04-18", 21, -7_400, "BILLPAY SBI CARDS")) },
  { id: "dad-sbi-1", kind: "deposit", institution: "State Bank of India", number: "XXXXXXX7702", holderIds: ["dad"], balance: 341_000 * R, principal: 300_000 * R, ratePct: 7.1, openedOn: "2025-02-14", maturesOn: "2028-02-14" },
  { id: "dad-sbi-2", kind: "deposit", institution: "State Bank of India", number: "XXXXXXX7719", holderIds: ["dad", "mum"], balance: 251_000 * R, principal: 225_000 * R, ratePct: 7, openedOn: "2025-04-01", maturesOn: "2027-04-01" },
  // The same joint deposit, added again from Sunita's own statement.
  { id: "mum-sbi-2", kind: "deposit", institution: "State Bank of India", number: "XXXXXXXXXX7719", holderIds: ["mum", "dad"], balance: 251_000 * R, principal: 225_000 * R, ratePct: 7, openedOn: "2025-04-01", maturesOn: "2027-04-01" },
  { id: "dad-demat", kind: "demat", institution: "NSDL", number: "XXXXXXXXXX4410", holderIds: ["dad"], balance: 2_870_000 * R, holdings: ["Coal India", "ONGC", "ITC Ltd"] },
  { id: "mum-hdfc", kind: "savings", institution: "HDFC Bank", number: "XXXXXXXXXX6120", holderIds: ["mum"], balance: 96_000 * R, coverage: HISTORY, txns: byDate(monthly("2025-04-07", 21, 18_000, "RENT RECEIVED"), [txn("2026-12-14", 214_250, "FD MATURITY PROCEEDS"), txn("2026-12-17", -200_000, "NEFT SURAKSHA LIFE INSURANCE CO")]) },
  { id: "mum-hdfc-fd", kind: "deposit", institution: "HDFC Bank", number: "XXXXXXX3358", holderIds: ["mum"], balance: 0, principal: 200_000 * R, ratePct: 6.95, openedOn: "2025-12-14", maturesOn: "2026-12-14", closedOn: "2026-12-14" },
  { id: "mum-fund", kind: "fund", institution: "Mutual funds", number: "XXXX7781", holderIds: ["mum"], balance: 1_680_000 * R, holdings: [] },
  { id: "rohan-axis", kind: "savings", institution: "Axis Bank", number: "XXXXXXXX1147", holderIds: ["rohan"], balance: 1_890_000 * R, coverage: HISTORY, txns: byDate(monthly("2025-04-01", 21, 140_000, "SALARY CREDIT")) },
];

export const mehtaFamily: Family = {
  people: [
    { id: "asha", name: "Asha", relation: "Daughter" },
    { id: "dad", name: "Ramesh", relation: "Father" },
    { id: "mum", name: "Sunita", relation: "Mother" },
    { id: "rohan", name: "Rohan", relation: "Brother" },
    { id: "kabir", name: "Kabir", relation: "Asha's son", guardianId: "asha" },
  ],
  accounts,
  outside: {
    asha: {
      tax: { startYear: 2025, rows: [
        { id: "a1", category: "savings_interest", source: "report", reporter: "HDFC BANK LIMITED", accountNumber: "50100123454821", amount: 9_460 * R },
        { id: "a2", category: "deposit_interest", source: "report", reporter: "STATE BANK OF INDIA", amount: 12_340 * R },
        { id: "a3", category: "dividend", source: "report", reporter: "INFOSYS LIMITED", amount: 8_600 * R },
        { id: "a4", category: "dividend", source: "report", reporter: "ITC LIMITED", amount: 4_050 * R },
      ] },
      credit: { asOf: "2026-12-20", loans: [
        { id: "home", lender: "HDFC BANK LIMITED", type: "home", openedOn: "2021-08-02", sanctioned: 5_200_000 * R, outstanding: 4_118_000 * R, emi: 46_300 * R, role: "borrower" },
        { id: "swift", lender: "SWIFTCASH FINANCE LTD", type: "personal", number: "SC88120", openedOn: "2026-08-21", sanctioned: 120_000 * R, outstanding: 96_400 * R, emi: 6_150 * R, role: "borrower" },
      ] },
    },
    dad: {
      tax: { startYear: 2025, rows: [
        { id: "d1", category: "deposit_interest", source: "report", reporter: "STATE BANK OF INDIA (AAACS8577K.AB123)", amount: 106_000 * R },
        ...[1, 2, 3, 4].map((q) => ({ id: `d1q${q}`, category: "deposit_interest" as const, source: "tds" as const, reporter: "STATE BANK OF INDIA (MUMS12345A)", amount: 26_500 * R })),
        { id: "d2", category: "savings_interest", source: "report", reporter: "ICICI BANK LIMITED", accountNumber: "001401569034", amount: 13_870 * R },
        { id: "d3", category: "savings_interest", source: "report", reporter: "THE COSMOS CO-OPERATIVE BANK LTD.", accountNumber: "0420501023307", amount: 1_840 * R },
        { id: "d4", category: "dividend", source: "report", reporter: "COAL INDIA LIMITED", amount: 21_200 * R },
        { id: "d5", category: "dividend", source: "report", reporter: "ONGC LTD", amount: 9_750 * R },
      ] },
      credit: { asOf: "2026-12-20", loans: [
        { id: "card", lender: "SBI CARDS AND PAYMENT SERVICES LTD", type: "card", openedOn: "2019-06-11", sanctioned: 200_000 * R, outstanding: 7_400 * R, role: "borrower" },
      ] },
    },
    mum: {
      tax: { startYear: 2025, rows: [
        { id: "m1", category: "savings_interest", source: "report", reporter: "HDFC BANK LIMITED", accountNumber: "50100998846120", amount: 2_310 * R },
        { id: "m2", category: "deposit_interest", source: "report", reporter: "HDFC BANK LIMITED", amount: 4_120 * R },
      ] },
      credit: { asOf: "2026-12-20", loans: [] },
    },
    rohan: {},
  },
};
