import { describe, expect, test } from "vitest";
import { findForgottenAccounts } from "@/engine/findings/accounts";
import { startHere } from "@/engine/start-here";
import { interestInYear } from "@/engine/interest";
import type { LinkedAccount, OutsideRecords } from "@/engine/types";
import { LAKH, RUPEE, demat, deposit, family, row, savings, tax } from "./helpers/family";

const run = (accounts: LinkedAccount[], outside: Record<string, OutsideRecords>, who = "dad") =>
  findForgottenAccounts(family(accounts, outside), who);
const verdicts = (f: ReturnType<typeof run>) => f.map((x) => x.verdict);

describe("deposits", () => {
  const linked = deposit();
  const earns = interestInYear(linked, 2025);

  test("interest that the linked deposit explains raises nothing to look at", () => {
    expect(verdicts(run([linked], { dad: tax(row({ amount: earns })) }))).toEqual(["explained"]);
  });

  test("interest left over points to a deposit nobody linked, with a size range", () => {
    const [f] = run([linked], { dad: tax(row({ amount: earns + 68_000 * RUPEE })) });
    expect(f.verdict).toBe("look");
    expect(f.amount).toBe(68_000 * RUPEE);
    expect(f.estimate!.low / LAKH).toBeCloseTo(9.07, 1);
    expect(f.estimate!.high / LAKH).toBeCloseTo(10.46, 1);
    expect(f.evidence.map((e) => e.record)).toEqual(["tax", "accounts"]);
  });

  test("the same interest listed as tax deducted and as a report is counted once", () => {
    const rows = [row({ amount: earns }), row({ source: "tds", amount: earns / 2 }), row({ source: "tds", amount: earns / 2 })];
    expect(verdicts(run([linked], { dad: tax(...rows) }))).toEqual(["explained"]);
  });

  test("a joint deposit linked by Mum explains Dad's interest", () => {
    const joint = deposit({ holderIds: ["mum", "dad"] });
    const [f] = run([joint], { dad: tax(row({ amount: earns })) });
    expect(f.verdict).toBe("explained");
  });

  test("Mum's own deposit never explains Dad's interest", () => {
    const hers = deposit({ holderIds: ["mum"] });
    const [f] = run([hers], { dad: tax(row({ amount: earns })) });
    expect(f.verdict).toBe("look");
    expect(JSON.stringify(f)).not.toContain("Mum");
  });

  test("a deposit closed during the year still explains its interest", () => {
    const closed = deposit({ closedOn: "2025-10-01" });
    expect(verdicts(run([closed], { dad: tax(row({ amount: interestInYear(closed, 2025) })) }))).toEqual(["explained"]);
  });

  test("a child's deposit explains interest reported under the guardian", () => {
    const childs = deposit({ holderIds: ["kid"] });
    expect(verdicts(run([childs], { me: tax(row({ amount: earns })) }, "me"))).toEqual(["explained"]);
  });

  test("years of interest reported at once is not turned into a huge missing deposit", () => {
    const certificate = deposit({ institution: "India Post", openedOn: "2020-06-01", maturesOn: "2025-06-01", closedOn: "2025-06-01", ratePct: 6.8 });
    const whole = Math.round(5 * LAKH * ((1 + 0.068 / 4) ** 20 - 1));
    const [f] = run([certificate], { dad: tax(row({ reporter: "DEPARTMENT OF POSTS", amount: whole })) });
    expect(f.verdict).toBe("cannot_tell");
    expect(f.estimate).toBeUndefined();
  });

  test("small rounding differences are ignored", () => {
    expect(verdicts(run([linked], { dad: tax(row({ amount: Math.round(earns * 1.03) })) }))).toEqual(["explained"]);
  });
});

describe("savings accounts", () => {
  test("matches on the visible digits", () => {
    const f = run([savings()], { dad: tax(row({ category: "savings_interest", reporter: "HDFC BANK LIMITED", accountNumber: "50100123454821", amount: 4_000 * RUPEE })) });
    expect(verdicts(f)).toEqual(["explained"]);
  });

  test("a second account at a linked bank is still found", () => {
    const f = run([savings()], { dad: tax(row({ category: "savings_interest", reporter: "HDFC BANK LIMITED", accountNumber: "50100999991234", amount: 900 * RUPEE })) });
    expect(verdicts(f)).toEqual(["look"]);
    expect(f[0].title).toContain("1234");
  });

  test("without an account number a linked account at that bank leaves it open", () => {
    const f = run([savings()], { dad: tax(row({ category: "savings_interest", reporter: "HDFC BANK LIMITED", amount: 900 * RUPEE })) });
    expect(verdicts(f)).toEqual(["cannot_tell"]);
  });
});

describe("shares and funds", () => {
  test("dividends from shares in a linked demat are explained", () => {
    expect(verdicts(run([demat()], { dad: tax(row({ category: "dividend", reporter: "ITC LIMITED", amount: 2_150 * RUPEE })) }))).toEqual(["explained"]);
  });

  test("several unknown dividends become one finding, not one alarm each", () => {
    const rows = ["ONGC LTD", "COAL INDIA LIMITED", "NTPC LIMITED"].map((reporter) => row({ category: "dividend", reporter, amount: 1_000 * RUPEE }));
    const f = run([demat()], { dad: tax(...rows) });
    expect(verdicts(f)).toEqual(["look"]);
    expect(f[0].amount).toBe(3_000 * RUPEE);
  });

  test("trades under an unlinked client number are found", () => {
    const f = run([demat()], { dad: tax(row({ category: "securities_trade", reporter: "NSDL", accountNumber: "IN30012399998888", amount: LAKH })) });
    expect(verdicts(f)).toEqual(["look"]);
  });
});

test("without a tax statement there is nothing to compare", () => {
  expect(run([deposit()], {})).toEqual([]);
});

test("start here lists each place once, largest first, with how to link it", () => {
  const list = startHere({ startYear: 2025, rows: [
    row({ category: "savings_interest", reporter: "HDFC BANK LIMITED", accountNumber: "50100123454821", amount: 4_000 * RUPEE }),
    row({ amount: 106_000 * RUPEE }),
    row({ source: "tds", amount: 53_000 * RUPEE }),
    row({ category: "dividend", reporter: "ITC LIMITED", amount: 2_150 * RUPEE }),
    row({ category: "dividend", reporter: "NTPC LIMITED", amount: 1_000 * RUPEE }),
  ] });
  expect(list.map((x) => [x.name, x.kind, x.income])).toEqual([
    ["State Bank of India", "deposit", 106_000 * RUPEE],
    ["HDFC Bank", "savings", 4_000 * RUPEE],
    ["Shares paying dividends", "demat", 3_150 * RUPEE],
  ]);
  expect(list[1].numberEnds).toBe("4821");
  expect(list[2].detail).toContain("ITC");
});

test("start here also lists demat accounts known only from trades", () => {
  const list = startHere({ startYear: 2025, rows: [row({ category: "securities_trade", reporter: "NSDL", accountNumber: "IN30012399998888", amount: LAKH })] });
  expect(list).toEqual([{ name: "Demat account", kind: "demat", numberEnds: "8888", detail: "Shares or funds were traded here", income: 0 }]);
});

test("an account from a bank that merged into a linked one is asked about, not reported as missing", () => {
  const now = savings({ institution: "DBS Bank", number: "XXXX1111" });
  const old = row({ category: "savings_interest", reporter: "THE LAXMI VILAS BANK LTD", accountNumber: "0455123498762222", amount: 2_000 * RUPEE });
  const [f] = run([now], { dad: tax(old) });
  expect(f.verdict).toBe("cannot_tell");
  expect(f.why).toMatch(/merged/i);
});

test("a merged bank with no linked successor is still reported", () => {
  const old = row({ category: "savings_interest", reporter: "SYNDICATE BANK", accountNumber: "0455123498762222", amount: 2_000 * RUPEE });
  expect(verdicts(run([savings()], { dad: tax(old) }))).toEqual(["look"]);
});
