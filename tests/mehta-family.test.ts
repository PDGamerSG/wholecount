import { expect, test } from "vitest";
import { checkFamily } from "@/engine/check";
import { mehtaFamily } from "@/data/mehta-family";

const result = checkFamily(mehtaFamily);
const open = (id: string) => result.people.find((p) => p.personId === id)!.findings.filter((f) => f.verdict !== "explained");

test("the demo family tells exactly the story in the deck", () => {
  expect(result.people.map((p) => [p.personId, p.status, p.toLookAt])).toEqual([["asha", "look", 1], ["dad", "look", 2], ["mum", "look", 1], ["rohan", "partly", 0]]);
  expect(result.linkedTotal).toBe(1_84_00_000_00);
});

test("the joint deposit both parents added is counted once, without asking either of them", () => {
  expect(result.countedOnce).toBe(2_51_000_00);
  for (const who of ["dad", "mum"]) expect(result.people.find((p) => p.personId === who)!.findings.find((f) => f.kind === "double")).toMatchObject({ verdict: "explained" });
});

test("Dad: 67,763 of SBI interest is unexplained, pointing to 9 to 10.4 lakh", () => {
  const [sbi, cosmos] = open("dad");
  expect(Math.round(sbi.amount / 100)).toBe(67_763);
  expect(sbi.estimate!.low / 1e7).toBeCloseTo(9.0, 1);
  expect(sbi.estimate!.high / 1e7).toBeCloseTo(10.4, 1);
  expect(cosmos.title).toBe("Cosmos Co-operative Bank account ending 3307 is not linked");
});

test("Mum: deposit money went to a new life insurer, act by 16 January", () => {
  expect(open("mum")).toMatchObject([{ kind: "money_move", actBy: "2027-01-16", verdict: "look", institution: "Suraksha Life" }]);
});

test("Asha: a loan she may not know, and her son's deposit is not mistaken for hers", () => {
  expect(open("asha")).toMatchObject([{ kind: "loan", institution: "Swiftcash Finance" }]);
});
