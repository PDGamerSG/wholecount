import { describe, expect, test } from "vitest";
import { checkFamily } from "@/engine/check";
import { findForgottenAccounts } from "@/engine/findings/accounts";
import { readStatement } from "@/engine/tax-statement";
import type { LinkedAccount } from "@/engine/types";
import { readAggregatorAccount } from "@/ingest/aggregator";
import { copiedDeposit } from "@/sim/copied-deposit";
import { LAKH, RUPEE, demat, deposit, family, row, savings, tax } from "./helpers/family";
import { statementFile } from "./helpers/statement-file";

/** Errors two judges reproduced by running the engine. */

const five = (o: Partial<LinkedAccount>) => deposit({ balance: 5 * LAKH, ...o });
const term = (ref: string, value: string, to: string, ends = "7719") => `<Account xmlns="http://api.rebit.org.in/FISchema/term_deposit" linkedAccRef="${ref}" maskedAccNumber="XXXXXXX${ends}" version="1.1" type="term_deposit">
<Profile><Holders type="SINGLE"><Holder name="X"/></Holders></Profile>
<Summary openingDate="2025-04-01" maturityDate="2027-04-01" principalAmount="225000" interestRate="7.0" currentValue="${value}"/>
<Transactions startDate="2025-04-01" endDate="${to}"/></Account>`;

describe("joining records", () => {
  test("a different rate or end date is asked about, not joined", () => {
    for (const other of [{ ratePct: 8 }, { maturesOn: "2030-04-01" }]) {
      const r = checkFamily(family([five({ id: "a" }), five({ id: "b", holderIds: ["mum"], ...other })]));
      expect(r).toMatchObject({ linkedTotal: 10 * LAKH, countedOnce: 0, maybeTwice: 5 * LAKH });
      expect(r.people.filter((p) => p.toLookAt).map((p) => p.personId)).toEqual(["dad", "mum"]);
    }
  });
  test("a deposit read twice keeps the balance of the later fetch", () => {
    const from = { institution: "State Bank of India", holderIds: ["dad"] };
    const older = readAggregatorAccount(term("r", "240000", "2026-05-31"), from).account;
    const newer = readAggregatorAccount(term("r", "251000", "2026-12-20"), from).account;
    for (const both of [[older, newer], [newer, older]]) expect(checkFamily(family(both)).linkedTotal).toBe(251_000 * RUPEE);
  });
  test("when no dates say which balance is newer, the lower one is used and it says so", () => {
    const r = checkFamily(family([five({ id: "a" }), five({ id: "b", holderIds: ["mum"], balance: 5.2 * LAKH })]));
    expect(r.linkedTotal).toBe(5 * LAKH);
    expect(r.people.find((p) => p.personId === "dad")!.findings.find((f) => f.kind === "double")!.why).toMatch(/lower/);
  });
  test("one reference used for two different accounts does not join them", () => {
    expect(checkFamily(family([five({ id: "ref" }), five({ id: "ref", institution: "HDFC Bank", number: "XXXX1661" })])).linkedTotal).toBe(10 * LAKH);
    expect(checkFamily(family([savings({ id: "ref", number: "XXXX1111" }), savings({ id: "ref", number: "XXXX2222" })])).linkedTotal).toBe(2 * LAKH);
  });
  test("answers that cannot all be true leave the question open", () => {
    const f = family([five({ id: "a", number: "000011117702" }), five({ id: "b", number: "XXXXXX7702" }), five({ id: "c", number: "000022227702" })]);
    const asked = checkFamily(f).people.flatMap((p) => p.findings.map((x) => x.id));
    const r = checkFamily(f, Object.fromEntries(asked.map((id) => [id, "same" as const])));
    expect(r.linkedTotal).toBe(15 * LAKH);
    expect(r.people.find((p) => p.personId === "dad")!.toLookAt).toBeGreaterThan(0);
  });
});

describe("the tax statement", () => {
  test("an interest section it does not know leaves the check incomplete", () => {
    const { statement, notRead } = readStatement(statementFile([{ title: "Interest from term deposits", src: "AIS_X", from: "STATE BANK OF INDIA", rows: [{ Amount: 5000 }] }]), 2025);
    expect(notRead).toEqual(["Interest from term deposits"]);
    expect(statement.incomplete).toBe(true);
    const p = checkFamily(family([savings()], { dad: { tax: statement, credit: { asOf: "2026-12-15", loans: [] } } })).people.find((x) => x.personId === "dad")!;
    expect(p.status).toBe("partly");
  });
  test("two demat accounts with the same ending are two questions", () => {
    const f = family([], { dad: tax(...["CDSL", "NSDL"].map((reporter, i) => row({ category: "securities_trade", reporter, accountNumber: `${i + 1}000000000005678`, amount: LAKH }))) });
    const ids = findForgottenAccounts(f, "dad").map((x) => x.id);
    expect(new Set(ids).size).toBe(2);
    expect(checkFamily(f, { [ids[0]]: "closed" }).people.find((p) => p.personId === "dad")!.toLookAt).toBe(1);
  });
  test("four shown digits that fit two linked accounts do not say which one it is", () => {
    const f = (ends: string) => family([savings({ number: "111111114821" }), savings({ number: "222222224821" })], { dad: tax(row({ category: "savings_interest", reporter: "HDFC BANK LTD", accountNumber: ends, amount: 900 * RUPEE })) });
    expect(findForgottenAccounts(f("XXXX4821"), "dad")[0].verdict).toBe("cannot_tell");
    expect(findForgottenAccounts(f("111111114821"), "dad")[0].verdict).toBe("explained");
  });
  test("one linked demat still explains its own trades", () => {
    const f = family([demat()], { dad: tax(row({ category: "securities_trade", reporter: "CDSL", accountNumber: "1208160012345678", amount: LAKH })) });
    expect(findForgottenAccounts(f, "dad")[0].verdict).toBe("explained");
  });
});

test("the copied-deposit test, with copies as a second holder might really bring them", () => {
  const all = { cases: 40, countedOnce: { alert: 40, question: 0, explainedAway: 0 } };
  expect(copiedDeposit("exact")).toMatchObject(all);
  expect(copiedDeposit("masked number, other holder first")).toMatchObject(all);
  // Without enough to join them, it must ask about the copy and must not promise a right total.
  // Nor may it say the bank's interest matches while that question is open.
  for (const kind of ["no start date", "different terms"] as const) {
    const r = copiedDeposit(kind);
    expect(r).toMatchObject({ cases: 40, askedAboutCopy: 40, totalsRight: 0 });
    expect(r.countedOnce.explainedAway).toBe(0);
  }
});
