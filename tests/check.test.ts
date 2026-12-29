import { describe, expect, test } from "vitest";
import { checkFamily, viewFor } from "@/engine/check";
import { LAKH, RUPEE, demat, deposit, family, loan, row, savings, tax } from "./helpers/family";
import { interestInYear } from "@/engine/interest";

const linked = deposit();
const clean = family([linked, savings()], { dad: { ...tax(row({ amount: interestInYear(linked, 2025) })), credit: { asOf: "2026-12-15", loans: [] } } });
const dad = (c: ReturnType<typeof checkFamily>) => c.people.find((p) => p.personId === "dad")!;

describe("each person's status", () => {
  test("all agree only when all three records were compared", () => {
    expect(dad(checkFamily(clean)).status).toBe("agree");
    const noCredit = { ...clean, outside: { dad: { tax: clean.outside.dad.tax } } };
    expect(dad(checkFamily(noCredit))).toMatchObject({ status: "partly", recordsAdded: 2 });
    expect(checkFamily(clean).people.find((p) => p.personId === "mum")).toMatchObject({ status: "not_checked", recordsAdded: 0 });
  });
  test("children are checked under their guardian, not listed as unchecked", () => {
    expect(checkFamily(clean).people.map((p) => p.personId)).toEqual(["me", "dad", "mum"]);
  });
  test("findings come first by urgency, then by size", () => {
    const f = family([savings()], { dad: { ...tax(row({ amount: 60_000 * RUPEE })), credit: { asOf: "2026-12-15", loans: [loan()] } } });
    expect(dad(checkFamily(f)).findings.map((x) => x.kind)).toEqual(["loan", "account"]);
  });
});

describe("the owner's answer", () => {
  const f = family([savings()], { dad: { ...tax(row({ amount: 60_000 * RUPEE })), credit: { asOf: "2026-12-15", loans: [] } } });
  const id = dad(checkFamily(f)).findings[0].id;
  test("settles a finding and is remembered by id", () => {
    const after = dad(checkFamily(f, { [id]: "closed" }));
    expect(after.toLookAt).toBe(0);
    expect(after.status).toBe("agree");
  });
  test("'not mine' keeps it open", () => {
    expect(dad(checkFamily(f, { [id]: "not_mine" })).toLookAt).toBe(1);
  });
});

describe("what another person may see", () => {
  const f = family([savings(), demat({ holderIds: ["mum"] })], { dad: { ...tax(row({ amount: 60_000 * RUPEE })), credit: { asOf: "2026-12-15", loans: [loan()] } } });
  const result = checkFamily(f);
  const [first, second] = dad(result).findings;

  test("only a status by default, never findings, amounts or names of banks", () => {
    const seen = viewFor("me", result, []);
    const his = seen.people.find((p) => p.personId === "dad")!;
    expect(his.findings).toEqual([]);
    expect(his.hidden).toBe(true);
    expect(JSON.stringify(seen)).not.toMatch(/State Bank|Quick Money|60,000/);
  });
  test("only the one finding the owner shared with that person", () => {
    const shares = [{ findingId: first.id, withId: "me" }];
    expect(viewFor("me", result, shares).people.find((p) => p.personId === "dad")!.findings.map((x) => x.id)).toEqual([first.id]);
    expect(viewFor("mum", result, shares).people.find((p) => p.personId === "dad")!.findings).toEqual([]);
    expect(second).toBeDefined();
  });
  test("the owner sees everything of their own", () => {
    expect(viewFor("dad", result, []).people.find((p) => p.personId === "dad")!.findings).toHaveLength(2);
  });
});

test("one asset is never counted for two people", () => {
  const joint = deposit({ holderIds: ["mum", "dad"], balance: 5 * LAKH });
  expect(checkFamily(family([joint])).linkedTotal).toBe(5 * LAKH);
});
