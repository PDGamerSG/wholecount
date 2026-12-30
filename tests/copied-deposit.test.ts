import { expect, test } from "vitest";
import { copiedDeposit } from "@/sim/copied-deposit";

test("a copied deposit hides missing ones, and counting once brings every one back", () => {
  const r = copiedDeposit();
  expect(r.cases).toBe(40);
  expect(r.alone.alert).toBe(40);
  expect(r.copied.alert).toBeLessThan(r.alone.alert);
  expect(r.countedOnce).toEqual({ alert: 40, question: 0, explainedAway: 0 });
});
