import { expect, test } from "vitest";
import { makeFamily } from "@/sim/families";
import { makeSet, score, simpleRules, wholecount } from "@/sim/score";

test("the same seed always makes the same family", () => {
  expect(makeFamily(7)).toEqual(makeFamily(7));
  expect(makeFamily(7)).not.toEqual(makeFamily(8));
});

test("finds nearly everything in everyday families without crying wolf", () => {
  const families = makeSet(60);
  const ours = score(wholecount, families);
  expect(ours.found / ours.planted).toBeGreaterThan(0.95);
  expect(ours.falseAlarms / ours.families).toBeLessThan(0.1);
  expect(score(simpleRules, families).falseAlarms).toBeGreaterThan(ours.falseAlarms);
});

test("no person's findings ever mention an account they do not hold", () => {
  for (const made of makeSet(60, "unseen")) {
    const all = wholecount(made);
    for (const p of made.family.people) {
      const theirs = made.family.accounts.filter((a) => !a.holderIds.includes(p.id) && !a.holderIds.some((h) => made.family.people.find((x) => x.id === h)?.guardianId === p.id));
      const text = JSON.stringify(all.filter((f) => f.personId === p.id));
      for (const a of theirs) expect(text).not.toContain(`"${a.id}"`);
    }
  }
});
