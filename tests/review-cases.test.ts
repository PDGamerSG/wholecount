import { describe, expect, test } from "vitest";
import { checkFamily, viewFor } from "@/engine/check";
import { findForgottenAccounts } from "@/engine/findings/accounts";
import { findUnknownLoans } from "@/engine/findings/loans";
import { findOddMoneyMoves } from "@/engine/findings/money-moves";
import { findStoppedIncome } from "@/engine/findings/stopped-income";
import { sameInstitution } from "@/engine/institutions";
import { interestInYear } from "@/engine/interest";
import { startHere } from "@/engine/start-here";
import { readStatement } from "@/engine/tax-statement";
import type { LinkedAccount, Txn } from "@/engine/types";
import { LAKH, RUPEE, demat, deposit, family, loan, row, savings, tax, txn } from "./helpers/family";
import { statementFile } from "./helpers/statement-file";

/** Wrong answers an outside review produced by running the engine. Each one is kept here. */

const every = (count: number, amount: number, text: string, from = "2025-04-05"): Txn[] =>
  Array.from({ length: count }, (_, i) => txn(new Date(Date.UTC(Number(from.slice(0, 4)), Number(from.slice(5, 7)) - 1 + i, Number(from.slice(8)))).toISOString().slice(0, 10), amount * RUPEE, text));
const loans = (txns: Txn[], ...ls: ReturnType<typeof loan>[]) => findUnknownLoans(family([savings({ txns })], { dad: { credit: { asOf: "2026-12-15", loans: ls } } }), "dad");
const hdfc = (o = {}) => loan({ lender: "HDFC BANK LIMITED", openedOn: "2025-08-10", sanctioned: 3 * LAKH, outstanding: 2.6 * LAKH, emi: 15_000 * RUPEE, ...o });

describe("a loan is explained only by its own repayments", () => {
  test("not by a card bill, an insurance premium or a rent of the same size", () => {
    for (const t of [[txn("2026-03-01", -800 * RUPEE, "BILLPAY HDFC BANK CREDIT CARD 1122")], [txn("2026-03-01", -5_000 * RUPEE, "ECS HDFC LIFE INSURANCE")], every(3, -15_000, "UPI HOUSE RENT", "2026-01-05")])
      expect(loans(t, hdfc())[0].verdict, t[0].narration).not.toBe("explained");
  });
  test("one stream of repayments does not explain two loans from the same bank", () => {
    const found = loans(every(20, -46_300, "ACH D- HDFC BANK LTD HOME LOAN"), hdfc({ id: "home", type: "home", openedOn: "2021-08-02", emi: 46_300 * RUPEE }), hdfc({ id: "other" }));
    expect(found.map((f) => [f.id, f.verdict])).toEqual([["dad:loan:home", "explained"], ["dad:loan:other", "look"]]);
  });
  test("an EMI that drifts, or leaves through a collection agency, still counts", () => {
    expect(loans(every(12, -15_600, "NACH DR RAZORPAY", "2025-09-10"), hdfc())[0].verdict).toBe("explained");
    expect(loans(every(12, -13_800, "EMI HDFC BANK LTD", "2025-09-10"), hdfc())[0].verdict).toBe("explained");
  });
  test("an unused card owes nothing, and nothing is claimed", () => {
    const [card] = loans([], loan({ type: "card", sanctioned: 3 * LAKH, outstanding: 0, emi: undefined }));
    expect(card).toMatchObject({ amount: 0, verdict: "cannot_tell" });
    expect(JSON.stringify(card)).not.toMatch(/you owe/);
  });
});

describe("the tax statement", () => {
  const sbi = row({ id: "r1", amount: 106_000 * RUPEE });
  const quarters = [1, 2, 3, 4].map((q) => row({ id: `q${q}`, source: "tds", amount: 26_500 * RUPEE }));
  const gapOf = (...rows: ReturnType<typeof row>[]) => findForgottenAccounts(family([deposit()], { dad: tax(...rows) }), "dad").find((f) => f.id.includes("deposit"))!.amount;
  test("a repeated row does not invent a deposit", () => {
    const once = gapOf(sbi, ...quarters);
    expect(gapOf(sbi, sbi, ...quarters)).toBe(once);
    expect(gapOf(sbi, { ...sbi, id: "r9" }, ...quarters)).toBe(once);
    expect(gapOf(sbi, ...quarters, ...quarters)).toBe(once);
  });
  test("tax deducted on another account is not the same income", () => {
    const linked = deposit({ number: "XXXX1111" });
    const rows = [row({ amount: interestInYear(linked, 2025), accountNumber: "90901111" }), row({ source: "tds", amount: 20_000 * RUPEE, accountNumber: "90902222" })];
    expect(findForgottenAccounts(family([linked], { dad: tax(...rows) }), "dad")[0]).toMatchObject({ verdict: "look", amount: 20_000 * RUPEE });
  });
  test("any interest at a bank with no linked deposit is unexplained", () => {
    expect(findForgottenAccounts(family([], { dad: tax(row({ amount: 400 * RUPEE })) }), "dad")[0].verdict).toBe("look");
  });
  test("far less interest than the deposits should earn does not match either", () => {
    expect(findForgottenAccounts(family([deposit()], { dad: tax(row({ amount: 1_000 * RUPEE })) }), "dad")[0].verdict).toBe("cannot_tell");
    expect(findForgottenAccounts(family([deposit({ holderIds: ["mum", "dad"] })], { dad: tax(row({ amount: 1_000 * RUPEE })) }), "dad")[0].verdict).toBe("explained");
  });
  test("two numbers with the same last four digits stay two accounts, in any order", () => {
    const rows = [row({ category: "savings_interest", reporter: "HDFC BANK LTD", accountNumber: "111111114821", amount: 3_000 * RUPEE }), row({ category: "savings_interest", reporter: "HDFC BANK LTD", accountNumber: "222222224821", amount: 2_000 * RUPEE })];
    const accounts = [savings({ number: "111111114821" })];
    for (const r of [rows, [...rows].reverse()]) {
      const found = findForgottenAccounts(family(accounts, { dad: tax(...r) }), "dad");
      expect(found.filter((f) => f.verdict === "look").map((f) => f.amount)).toEqual([2_000 * RUPEE]);
      expect(startHere({ startYear: 2025, rows: r })).toHaveLength(2);
    }
  });
  test("a trade at NSDL is not explained by a CDSL account with the same ending", () => {
    const f = family([demat()], { dad: tax(row({ category: "securities_trade", reporter: "NSDL", accountNumber: "9999000011115678", amount: LAKH })) });
    expect(findForgottenAccounts(f, "dad")[0].verdict).toBe("look");
  });
  test("a known section with an unknown amount column is reported, not read as empty", () => {
    const { statement, notRead } = readStatement(statementFile([{ title: "Interest from deposit", src: "AIS_SFT_ACNT", from: "STATE BANK OF INDIA", rows: [{ "Interest Paid (INR)": "1,06,000" }] }]), 2025);
    expect(statement.rows).toEqual([]);
    expect(notRead).toEqual(["Interest from deposit"]);
  });
});

describe("answers and shares belong to what was seen", () => {
  const closed = deposit({ id: "x", institution: "HDFC Bank" });
  const year = (startYear: number, rupees: number) => family([closed], { dad: { tax: { startYear, rows: [row({ amount: rupees * RUPEE })] } } });
  const finding = (f: ReturnType<typeof year>, answers = {}) => checkFamily(f, answers).people.find((p) => p.personId === "dad")!;
  test("last year's answer does not close this year's finding", () => {
    const [old] = finding(year(2024, 60_000)).findings;
    const now = finding(year(2025, 120_000), { [old.id]: "closed" });
    expect(now.toLookAt).toBe(1);
    expect(viewFor("me", checkFamily(year(2025, 120_000)), [{ findingId: old.id, withId: "me" }]).people.flatMap((p) => p.findings)).toEqual([]);
  });
  test("an answer or a share given for one amount does not cover a much larger one", () => {
    const [old] = finding(year(2025, 60_000)).findings;
    expect(finding(year(2025, 61_000), { [old.id]: { answer: "closed", amount: old.amount } }).toLookAt).toBe(0);
    expect(finding(year(2025, 120_000), { [old.id]: { answer: "closed", amount: old.amount } }).toLookAt).toBe(1);
    const seen = (rupees: number) => viewFor("me", checkFamily(year(2025, rupees)), [{ findingId: old.id, withId: "me", amount: old.amount }]).people.flatMap((p) => p.findings).length;
    expect([seen(61_000), seen(120_000)]).toEqual([1, 0]);
  });
});

describe("where deposit money went", () => {
  const ended = (o: Partial<LinkedAccount> = {}) => deposit({ institution: "HDFC Bank", principal: 2 * LAKH, openedOn: "2025-12-05", maturesOn: "2026-12-05", closedOn: "2026-12-05", balance: 0, ...o });
  const moves = (...accounts: LinkedAccount[]) => findOddMoneyMoves(family(accounts), "dad").filter((f) => f.verdict !== "explained");
  const credit = txn("2026-12-05", 214_000 * RUPEE, "FD MATURITY PROCEEDS");

  test("a mutual fund SIP is not a life policy", () => {
    expect(moves(savings({ txns: [txn("2026-12-17", -50_000 * RUPEE, "NACH ICICI PRUDENTIAL MUTUAL FUND SIP")] }))).toEqual([]);
    expect(moves(savings({ txns: [txn("2026-12-17", -50_000 * RUPEE, "ACH D- SBI MF LIFECYCLE FUND")] }))).toEqual([]);
  });
  test("money that leaves in three parts to one payee has not stayed", () => {
    const parts = [6, 7, 8].map((d) => txn(`2026-12-0${d}`, -70_000 * RUPEE, "NEFT SUNRISE TRADERS"));
    expect(moves(savings({ txns: [credit, ...parts] }), ended())).toMatchObject([{ amount: 210_000 * RUPEE }]);
  });
  test("one credit cannot be the proceeds of two deposits", () => {
    expect(moves(savings({ txns: [credit] }), ended({ id: "a", number: "XX1111" }), ended({ id: "b", number: "XX2222" }))).toHaveLength(1);
  });
  test("a week nobody can see is not proof that money is missing", () => {
    const a = savings({ coverage: { from: "2025-04-01", to: "2026-11-30" } });
    const b = savings({ number: "XXXX0002", coverage: { from: "2026-12-15", to: "2026-12-20" } });
    expect(moves(a, b, ended())).toMatchObject([{ verdict: "cannot_tell" }]);
  });
  test("a far larger deposit at another bank is not a renewal", () => {
    const big = deposit({ institution: "Axis Bank", principal: 30 * LAKH, openedOn: "2026-12-12", maturesOn: "2029-12-12" });
    expect(moves(savings(), ended(), big)).toMatchObject([{ verdict: "look" }]);
  });
});

describe("counting once", () => {
  const total = (...a: LinkedAccount[]) => checkFamily(family(a));
  test("the same delivery twice is one account, even without entries", () => {
    const a = savings({ id: "ref" });
    expect(total(a, { ...a })).toMatchObject({ linkedTotal: LAKH, maybeTwice: 0 });
  });
  test("a slash in the bank text does not make a new entry", () => {
    const with_ = (text: string) => savings({ txns: every(4, 18_000, text) });
    expect(total(with_("NEFT RENT CREDIT"), with_("NEFT/RENT-CREDIT")).linkedTotal).toBe(LAKH);
  });
  test("two holders who disagree both keep the question", () => {
    const f = family([savings({ id: "a" }), savings({ id: "b", holderIds: ["mum"] })]);
    const r = checkFamily(f, { "dad:double:a": "same", "mum:double:b": "different" });
    expect(r.people.filter((p) => p.toLookAt).map((p) => p.personId)).toEqual(["dad", "mum"]);
  });
  test("later the same day is newer", () => {
    const at = (asOf: string, balance: number) => savings({ number: "50100123454821", asOf, balance });
    expect(total(at("2026-12-20T09:00:00+05:30", LAKH), at("2026-12-20T19:00:00+05:30", 80_000 * RUPEE)).linkedTotal).toBe(80_000 * RUPEE);
    expect(total(at("2026-12-20T03:00:00Z", LAKH), at("2026-12-20T07:00:00+05:30", 80_000 * RUPEE)).linkedTotal).toBe(LAKH);
  });
  test("a masked record cannot join two different full numbers", () => {
    const n = (id: string, number: string) => deposit({ id, number, balance: 5 * LAKH });
    for (const o of [["a", "b", "c"], ["a", "c", "b"], ["b", "a", "c"], ["b", "c", "a"], ["c", "a", "b"], ["c", "b", "a"]]) {
      const all = { a: n("a", "000011117702"), b: n("b", "XXXXXX7702"), c: n("c", "000022227702") };
      expect(total(...o.map((k) => all[k as "a"])).linkedTotal).toBe(15 * LAKH);
    }
  });
});

describe("stopped income", () => {
  const run = (...a: LinkedAccount[]) => findStoppedIncome(family(a), "dad");
  test("another tenant's rent does not explain a missing one", () => {
    expect(run(savings({ txns: [...every(15, 18_000, "NEFT RENT RAVI KUMAR"), ...every(21, 18_000, "NEFT RENT MEENA SHAH", "2025-04-07")] }))).toMatchObject([{ verdict: "look" }]);
  });
  test("a deposit that cannot be tied to the interest does not explain it", () => {
    const interest = Array.from({ length: 12 }, (_, i) => every(1, 9_000, "FD INT 1111", `${i < 9 ? 2025 : 2026}-${String(((i + 3) % 12) + 1).padStart(2, "0")}-05`)[0]);
    const f = run(savings({ institution: "State Bank of India", txns: interest }), deposit({ number: "XXXX2222", closedOn: "2026-04-01" }), deposit({ number: "XXXX1111" }));
    expect(f[0].verdict).not.toBe("explained");
  });
  test("a one rupee credit is not a pension", () => {
    expect(run(savings({ txns: [...every(19, 62_000, "PENSION CREDIT"), txn("2026-12-01", RUPEE, "PENSION CREDIT")] }))).toMatchObject([{ verdict: "look" }]);
  });
});

test("Corporation Bank became Union Bank of India", () => {
  expect(sameInstitution("CORPORATION BANK", "Corporation Bank")).toBe(true);
  const f = family([savings({ institution: "Union Bank of India", number: "XXXX9999" })], { dad: tax(row({ category: "savings_interest", reporter: "CORPORATION BANK", accountNumber: "123456784444", amount: 900 * RUPEE })) });
  expect(findForgottenAccounts(f, "dad")[0].verdict).toBe("cannot_tell");
});

describe("reasons shown to the owner", () => {
  test("a child's deposit is named as the reason it fits", () => {
    const kid = deposit({ holderIds: ["kid"] });
    const [f] = findForgottenAccounts(family([kid], { me: tax(row({ amount: interestInYear(kid, 2025) })) }), "me");
    expect(f.tested.find((t) => /child/.test(t.reason))!.fits).toBe(true);
  });
  test("an account that is not linked can never be ruled out", () => {
    expect(loans([], hdfc())[0].tested.find((t) => /not linked/.test(t.reason))!.fits).toBe("unknown");
  });
  test("the money a deposit paid out is shown, not the money put in", () => {
    const d = deposit({ institution: "HDFC Bank", principal: 2 * LAKH, openedOn: "2025-12-05", maturesOn: "2026-12-05", closedOn: "2026-12-05", balance: 0 });
    const [f] = findOddMoneyMoves(family([d, savings({ txns: [txn("2026-12-05", 214_000 * RUPEE, "FD PROCEEDS"), txn("2026-12-08", -2 * LAKH, "NEFT HDFC LIFE INSURANCE CO")] })]), "dad");
    expect(f.evidence[0].amount).toBe(214_000 * RUPEE);
  });
});

/** Found by the families in src/outside, written without sight of the engine. */
describe("cases from the outside families", () => {
  const canara = (number: string, linked: Partial<LinkedAccount>) =>
    findForgottenAccounts(family([savings({ institution: "Syndicate Bank", ...linked })], { dad: tax(row({ category: "savings_interest", reporter: "CANARA BANK", accountNumber: number, amount: 5_000 * RUPEE })) }), "dad")[0].verdict;
  test("a merger is known in both directions", () => {
    expect(canara("77001234 1389", { number: "XXXX1389" })).toBe("explained");
    expect(canara("77001234 1389", { number: "XXXX9999" })).toBe("cannot_tell");
  });
  test("deposits linked under the old bank name explain the new name's interest", () => {
    const d = deposit({ institution: "Syndicate Bank" });
    expect(findForgottenAccounts(family([d], { dad: tax(row({ reporter: "CANARA BANK", amount: interestInYear(d, 2025) })) }), "dad")[0].verdict).toBe("explained");
  });
  test("a bank's tax office is the bank", () => {
    expect(sameInstitution("UNION BANK OF INDIA - TDS CELL (MUMU01234A)", "Union Bank of India")).toBe(true);
  });
  const months = (texts: string[], amount: number, count = 14) => Array.from({ length: count }, (_, i) => txn(new Date(Date.UTC(2025, 3 + i, 5)).toISOString().slice(0, 10), amount * RUPEE, texts[i % texts.length]));
  const stopped = (txns: Txn[]) => findStoppedIncome(family([savings({ txns })]), "dad");
  test("a pension in the bank's own shorthand", () => {
    expect(stopped(months(["BY PEN CR/CPPC/PPO-7554/2025-04"], 22_500))).toMatchObject([{ verdict: "look", amount: 22_500 * RUPEE }]);
  });
  test("one tenant paying under two texts is one income", () => {
    expect(stopped(months(["IMPS/P2A/K NAIR/HOUSE RENT B12", "UPI/K NAIR/FLAT B12 RENT"], 25_000))).toMatchObject([{ verdict: "look" }]);
  });
  test("two tenants paying the same rent are two incomes", () => {
    const [a, b] = [months(["UPI/K NAIR/RENT"], 25_000), months(["UPI/M SHAH/RENT"], 25_000, 21)];
    expect(stopped([...a, ...b])).toHaveLength(1);
  });
});

describe("second review", () => {
  const pension = (n: number, from = "2025-04-05") => every(n, 62_000, "PENSION CREDIT", from);
  test("a payment due in days nobody can see has not stopped", () => {
    const old = savings({ id: "old", number: "50100123454821", coverage: { from: "2025-04-01", to: "2026-03-31" }, txns: pension(12) });
    const now = savings({ id: "now", number: "50100123454821", coverage: { from: "2026-08-01", to: "2026-12-20" }, txns: [] });
    expect(checkFamily(family([old, now])).people.flatMap((p) => p.findings).filter((f) => f.kind === "income")).toEqual([]);
  });
  test("receiving the same record again does not change what the family is told", () => {
    const a = deposit({ id: "a" });
    const b = deposit({ id: "b", holderIds: ["mum"] });
    const { countedOnce, linkedTotal } = checkFamily(family([a, b]));
    expect(checkFamily(family([a, b, { ...b }, { ...a }]))).toMatchObject({ countedOnce, linkedTotal });
  });
  test("an answer about which account it is does not lapse when the balance moves", () => {
    const pair = (balance: number) => family([savings({ id: "a", balance }), savings({ id: "b", holderIds: ["mum"], balance })]);
    const answers = { "dad:double:a": { answer: "same" as const, amount: LAKH } };
    const dad = checkFamily(pair(3 * LAKH), answers).people.find((p) => p.personId === "dad")!;
    expect(dad.toLookAt).toBe(0);
    expect(checkFamily(pair(3 * LAKH), answers).linkedTotal).toBe(3 * LAKH);
  });
  test("an amount that is not a number is reported, not skipped", () => {
    const { statement, notRead } = readStatement(statementFile([{ title: "Interest from deposit", src: "AIS_SFT_ACNT", from: "STATE BANK OF INDIA", rows: [{ "Interest amount": "12.5 lakh approx" }] }]), 2025);
    expect(statement).toMatchObject({ rows: [], incomplete: true });
    expect(notRead).toEqual(["Interest from deposit"]);
  });
});
