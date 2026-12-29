import { describe, expect, test } from "vitest";
import { findUnknownLoans } from "@/engine/findings/loans";
import type { LinkedAccount, Loan } from "@/engine/types";
import { LAKH, RUPEE, family, loan, row, savings, tax, txn } from "./helpers/family";

const run = (accounts: LinkedAccount[], ...loans: Loan[]) =>
  findUnknownLoans(family(accounts, { dad: { credit: { asOf: "2026-12-15", loans } } }), "dad");
const verdict = (f: ReturnType<typeof run>) => f.map((x) => x.verdict);

test("a loan with no money received and no EMI paid needs a look", () => {
  const [f] = run([savings()], loan());
  expect(f.verdict).toBe("look");
  expect(f.amount).toBe(2.6 * LAKH);
  expect(f.evidence.map((e) => e.record)).toEqual(["credit", "accounts"]);
});

describe("ordinary loans are explained", () => {
  test("the loan money reached a linked account, less a fee", () => {
    expect(verdict(run([savings({ txns: [txn("2026-06-12", 2.94 * LAKH, "NEFT QUICK MONEY FINANCE")] })], loan()))).toEqual(["explained"]);
  });
  test("EMIs leave a linked account under the lender's name", () => {
    const txns = ["2026-07-05", "2026-08-05"].map((d) => txn(d, -11_200 * RUPEE, "ACH D- QUICKMONEY FIN 8821"));
    expect(verdict(run([savings({ txns })], loan()))).toEqual(["explained"]);
  });
  test("EMIs of the exact amount every month, under a collection agency's name", () => {
    const txns = ["2026-07-05", "2026-08-05", "2026-09-05"].map((d) => txn(d, -11_200 * RUPEE, "NACH DR RAZORPAY"));
    expect(verdict(run([savings({ txns })], loan()))).toEqual(["explained"]);
  });
  test("a card whose bill is paid", () => {
    const card = loan({ type: "card", lender: "SBI Cards and Payment Services Ltd", emi: undefined, sanctioned: 2 * LAKH, outstanding: 18_000 * RUPEE });
    expect(verdict(run([savings({ txns: [txn("2026-09-02", -9_000 * RUPEE, "BILLPAY SBI CARDS 4412")] })], card))).toEqual(["explained"]);
  });
  test("a joint account counts, because Dad holds it too", () => {
    const joint = savings({ holderIds: ["mum", "dad"], txns: [txn("2026-06-11", 3 * LAKH, "QUICK MONEY")] });
    expect(verdict(run([joint], loan()))).toEqual(["explained"]);
  });
});

describe("honest doubt", () => {
  test("a loan opened before the linked history starts, with no sign of EMIs yet closed", () => {
    expect(verdict(run([savings()], loan({ openedOn: "2021-01-10", closedOn: "2024-02-01", outstanding: 0 })))).toEqual([]);
  });
  test("with no bank history linked, nothing can be said", () => {
    expect(verdict(run([], loan()))).toEqual(["cannot_tell"]);
  });
  test("history that stops before the loan was taken cannot prove anything", () => {
    expect(verdict(run([savings({ coverage: { from: "2025-04-01", to: "2026-05-01" } })], loan()))).toEqual(["cannot_tell"]);
  });
  test("a loan too new for its first EMI is still checked for the money received", () => {
    expect(verdict(run([savings()], loan({ openedOn: "2026-12-10" })))).toEqual(["look"]);
  });
  test("standing guarantee for someone is named as that, not as a stranger's loan", () => {
    const [f] = run([savings()], loan({ role: "guarantor" }));
    expect(f.verdict).toBe("cannot_tell");
    expect(f.why).toMatch(/guarantor/i);
  });
  test("an unlinked savings account might hold the answer, so say so first", () => {
    const fam = family([savings()], { dad: { ...tax(row({ category: "savings_interest", reporter: "COSMOS CO-OPERATIVE BANK LTD", accountNumber: "0099887766", amount: 900 * RUPEE })), credit: { asOf: "2026-12-15", loans: [loan()] } } });
    const [f] = findUnknownLoans(fam, "dad");
    expect(f.verdict).toBe("look");
    expect(f.tested.find((t) => /not linked/i.test(t.reason))?.fits).toBe("unknown");
  });
});

test("another person's account never explains Dad's loan or appears in it", () => {
  const hers = savings({ holderIds: ["mum"], institution: "Axis Bank", txns: [txn("2026-06-12", 3 * LAKH, "QUICK MONEY")] });
  const [f] = run([savings(), hers], loan());
  expect(f.verdict).toBe("look");
  expect(JSON.stringify(f)).not.toMatch(/Axis|Mum/);
});

test("says plainly that other people's accounts were not searched", () => {
  const [f] = run([savings()], loan());
  expect(f.tested.find((t) => /someone else/i.test(t.reason))?.fits).toBe("unknown");
});

describe("weaknesses found by the unseen families", () => {
  test("a similar amount arriving near the date is not proof on its own", () => {
    const [f] = run([savings({ txns: [txn("2026-06-14", 2.9 * LAKH, "SALARY BONUS")] })], loan());
    expect(f.verdict).toBe("look");
    expect(f.why).toMatch(/similar amount/i);
  });
  test("the same amount with the lender's name is proof", () => {
    expect(verdict(run([savings({ txns: [txn("2026-06-14", 2.9 * LAKH, "IMPS QUICK MONEY FIN")] })], loan()))).toEqual(["explained"]);
  });
  test("without repayment history to check, a similar amount leaves it open", () => {
    const short = savings({ coverage: { from: "2025-04-01", to: "2026-06-25" }, txns: [txn("2026-06-14", 2.9 * LAKH, "IMPS CREDIT")] });
    expect(verdict(run([short], loan()))).toEqual(["cannot_tell"]);
  });
  test("an EMI that drifts a little each month is still an EMI", () => {
    const txns = [0, 1, 2, 3, 4].map((i) => txn(`2026-0${i + 7 > 9 ? 9 : i + 7}-05`, -(11_200 + i * 60) * RUPEE, "NACH DR DIGIO"));
    expect(verdict(run([savings({ txns })], loan()))).toEqual(["explained"]);
  });
  test("ordinary spending of a similar size to different people is not an EMI", () => {
    const txns = [txn("2026-07-05", -11_000 * RUPEE, "UPI CROMA"), txn("2026-08-09", -11_300 * RUPEE, "UPI TITAN"), txn("2026-09-14", -11_100 * RUPEE, "UPI IKEA")];
    expect(verdict(run([savings({ txns })], loan()))).toEqual(["look"]);
  });
  test("monthly rent close to the EMI is not a repayment", () => {
    const txns = ["07", "08", "09", "10"].map((m) => txn(`2026-${m}-05`, -11_500 * RUPEE, "UPI HOUSE RENT"));
    expect(verdict(run([savings({ txns })], loan()))).toEqual(["look"]);
  });
});
