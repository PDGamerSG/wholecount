import { describe, expect, test } from "vitest";
import { findOddMoneyMoves } from "@/engine/findings/money-moves";
import type { LinkedAccount } from "@/engine/types";
import { LAKH, RUPEE, deposit, family, savings, txn } from "./helpers/family";

const run = (...accounts: LinkedAccount[]) => findOddMoneyMoves(family(accounts), "dad");
const verdict = (f: ReturnType<typeof run>) => f.map((x) => x.verdict);

const matured = (o: Partial<LinkedAccount> = {}) =>
  deposit({ institution: "HDFC Bank", principal: 2 * LAKH, ratePct: 7, openedOn: "2025-12-05", maturesOn: "2026-12-05", closedOn: "2026-12-05", ...o });
const credit = txn("2026-12-05", 2.14 * LAKH, "FD MATURITY PROCEEDS");

describe("after a deposit matures", () => {
  test("money paid to a new life insurer needs a look, with a last safe day", () => {
    const [f, ...rest] = run(matured(), savings({ txns: [credit, txn("2026-12-08", -2 * LAKH, "NEFT HDFC LIFE INSURANCE CO")] }));
    expect(rest).toEqual([]);
    expect(f.verdict).toBe("look");
    expect(f.actBy).toBe("2027-01-07");
    expect(f.amount).toBe(2 * LAKH);
    expect(f.why).not.toMatch(/fraud|mis-?sold|scam/i);
  });

  test("a yearly renewal to an insurer already paid before is explained", () => {
    const old = txn("2025-12-10", -2 * LAKH, "NEFT HDFC LIFE INSURANCE CO");
    expect(verdict(run(matured(), savings({ txns: [old, credit, txn("2026-12-08", -2 * LAKH, "NEFT HDFC LIFE INSURANCE CO")] })))).toEqual(["explained"]);
  });

  test("money that simply stays in the account is explained", () => {
    expect(verdict(run(matured(), savings({ txns: [credit] })))).toEqual(["explained"]);
  });

  test("a new linked deposit of similar size is explained", () => {
    const renewed = deposit({ institution: "HDFC Bank", number: "XX9911", principal: 2.14 * LAKH, openedOn: "2026-12-05", maturesOn: "2027-12-05" });
    expect(verdict(run(matured(), renewed, savings()))).toEqual(["explained"]);
  });

  test("proceeds less tax deducted still match", () => {
    expect(verdict(run(matured(), savings({ txns: [txn("2026-12-07", 2.128 * LAKH, "FD CLOSURE")] })))).toEqual(["explained"]);
  });

  test("proceeds that never show up need a look", () => {
    const [f] = run(matured(), savings());
    expect(f.verdict).toBe("look");
    expect(f.title).toMatch(/not seen/i);
  });

  test("if bank history ends before the money could arrive, nothing can be said", () => {
    expect(verdict(run(matured(), savings({ coverage: { from: "2025-04-01", to: "2026-12-04" } })))).toEqual(["cannot_tell"]);
  });

  test("a large payment to someone never paid before is asked about, not accused", () => {
    const [f] = run(matured(), savings({ txns: [credit, txn("2026-12-09", -1.9 * LAKH, "RTGS SUNRISE TRADERS")] }));
    expect(f.verdict).toBe("cannot_tell");
    expect(f.title).toMatch(/do you know/i);
  });

  test("a transfer to Dad's own linked account is explained", () => {
    const other = savings({ institution: "ICICI Bank", number: "XXXX3310", txns: [txn("2026-12-09", 2 * LAKH, "NEFT FROM DAD")] });
    expect(verdict(run(matured(), savings({ txns: [credit, txn("2026-12-09", -2 * LAKH, "NEFT ICICI 3310")] }), other))).toEqual(["explained"]);
  });
});

describe("insurers without a deposit", () => {
  test("a large first payment to a life insurer needs a look on its own", () => {
    const [f] = run(savings({ txns: [txn("2026-11-20", -1 * LAKH, "LIC OF INDIA PREMIUM")] }));
    expect(f.verdict).toBe("look");
    expect(f.actBy).toBe("2026-12-20");
  });
  test("a small term premium is left alone", () => {
    expect(run(savings({ txns: [txn("2026-11-20", -14_000 * RUPEE, "HDFC LIFE CLICK2PROTECT")] }))).toEqual([]);
  });
  test("with under 13 months of history a renewal cannot be ruled out", () => {
    const [f] = run(savings({ coverage: { from: "2026-08-01", to: "2026-12-20" }, txns: [txn("2026-11-20", -1 * LAKH, "LIC OF INDIA PREMIUM")] }));
    expect(f.verdict).toBe("cannot_tell");
  });
  test("monthly premiums to one insurer make one finding", () => {
    const txns = ["2026-09-01", "2026-10-01", "2026-11-01"].map((d) => txn(d, -30_000 * RUPEE, "MAX LIFE INSURANCE"));
    expect(run(savings({ txns }))).toHaveLength(1);
  });
});

test("names the insurer the way people know it", () => {
  const [f] = run(savings({ txns: [txn("2026-11-20", -1 * LAKH, "ECS LIC OF INDIA 88120 PREMIUM")] }));
  expect(f.institution).toBe("LIC");
});

test("proceeds paid as principal and interest separately still count as arrived", () => {
  const txns = [txn("2026-12-05", 2 * LAKH, "FD PRINCIPAL"), txn("2026-12-05", 14_371 * RUPEE, "FD INTEREST")];
  expect(verdict(run(matured(), savings({ txns })))).toEqual(["explained"]);
});
