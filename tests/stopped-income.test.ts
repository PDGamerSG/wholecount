import { describe, expect, test } from "vitest";
import { findStoppedIncome } from "@/engine/findings/stopped-income";
import type { LinkedAccount, Txn } from "@/engine/types";
import { RUPEE, deposit, family, row, savings, tax, txn } from "./helpers/family";

const every = (months: number, count: number, amount: number, text: string, day = 1, from = "2025-04"): Txn[] =>
  Array.from({ length: count }, (_, i) => {
    const [y, m] = from.split("-").map(Number);
    return txn(new Date(Date.UTC(y, m - 1 + i * months, day)).toISOString().slice(0, 10), amount * RUPEE, text);
  });
const pension = (count: number) => every(1, count, 62_000, "PENSION CREDIT CPPC");
const run = (accounts: LinkedAccount[], outside = {}) => findStoppedIncome(family(accounts, outside), "dad");

describe("regular income that stopped", () => {
  test("a pension that came every month and then did not", () => {
    const [f] = run([savings({ txns: pension(20) })]);
    expect(f).toMatchObject({ kind: "income", verdict: "look", amount: 62_000 * RUPEE });
    expect(f.title).toMatch(/pension/i);
    expect(f.why).toContain("1 November 2026");
  });
  test("a pension still arriving raises nothing", () => {
    expect(run([savings({ txns: pension(21) })])).toEqual([]);
  });
  test("a payment a few days late is not stopped", () => {
    expect(run([savings({ txns: pension(20), coverage: { from: "2025-04-01", to: "2026-12-10" } })])).toEqual([]);
  });
  test("history that ends early proves nothing", () => {
    expect(run([savings({ txns: pension(14), coverage: { from: "2025-04-01", to: "2026-05-31" } })])).toEqual([]);
  });
  test("rent and quarterly interest are followed too", () => {
    expect(run([savings({ txns: every(1, 12, 18_000, "NEFT RENT FLAT 4B") })])).toMatchObject([{ verdict: "look" }]);
    expect(run([savings({ txns: every(3, 5, 9_000, "FD INTEREST PAYOUT") })])).toMatchObject([{ verdict: "look" }]);
  });
  test("a quarterly payment between two quarters is not stopped", () => {
    expect(run([savings({ txns: every(3, 7, 9_000, "FD INTEREST PAYOUT") })])).toEqual([]);
  });
});

describe("ordinary reasons", () => {
  test("it now arrives in another linked account", () => {
    const old = savings({ txns: pension(15) });
    const now = savings({ number: "XXXX9999", institution: "Axis Bank", txns: every(1, 6, 63_500, "PENSION SBI", 2, "2026-07") });
    expect(run([old, now])).toMatchObject([{ verdict: "explained" }]);
  });
  test("the same money under a new bank text", () => {
    expect(run([savings({ txns: [...pension(15), ...every(1, 6, 62_000, "NEFT CR PENSION DISBURSEMENT", 3, "2026-07")] })]).filter((f) => f.verdict !== "explained")).toEqual([]);
  });
  test("interest ends because the deposit ended", () => {
    const bank = savings({ institution: "State Bank of India", txns: every(3, 5, 9_000, "FD INTEREST PAYOUT") });
    expect(run([bank, deposit({ closedOn: "2026-05-10" })])).toMatchObject([{ verdict: "explained" }]);
  });
  test("an account that is not linked could be receiving it", () => {
    const [f] = run([savings({ txns: pension(20) })], { dad: tax(row({ category: "savings_interest", reporter: "THE COSMOS CO-OP BANK LTD", accountNumber: "0420501023307", amount: 900 * RUPEE })) });
    expect(f.verdict).toBe("cannot_tell");
    expect(f.why).toContain("Cosmos");
  });
  test("salary is left out: the person knows they changed jobs", () => {
    expect(run([savings({ txns: every(1, 15, 90_000, "SALARY CREDIT") })])).toEqual([]);
  });
  test("a few payments are not a habit, and rent paid out is not income", () => {
    expect(run([savings({ txns: pension(4) })])).toEqual([]);
    expect(run([savings({ txns: every(1, 15, -18_000, "UPI HOUSE RENT") })])).toEqual([]);
  });
  test("something that stopped long ago is old news", () => {
    expect(run([savings({ txns: every(1, 8, 18_000, "RENT RECEIVED", 1, "2024-01"), coverage: { from: "2024-01-01", to: "2026-12-20" } })])).toEqual([]);
  });
});
