import { expect, test } from "vitest";
import { checkFamily } from "@/engine/check";
import { sameAccount } from "@/engine/same-account";
import { deposit, family, RUPEE } from "./helpers/family";

/**
 * Seven made-up deposit statements, written to test how an app tells deposits apart.
 * Three are the same joint deposit. The other four are different deposits, and each
 * shares its last four digits with another one.
 */
const bank = { institution: "Sampleton Bank Ltd", holderIds: ["dad", "mum"] };
const first = deposit({ ...bank, id: "1", number: "50300012347719", principal: 225_000 * RUPEE, ratePct: 7, openedOn: "2025-04-01", maturesOn: "2028-04-01", balance: 249_682 * RUPEE, asOf: "2026-10-31" });
const again = { ...first, id: "2", holderIds: ["mum", "dad"], asOf: "2026-11-30" };
const masked = { ...again, id: "3", number: "XXXXXXXXXX7719" };
const older = { principal: 400_000 * RUPEE, ratePct: 6.5, openedOn: "2024-06-10", maturesOn: "2027-06-10", balance: 462_449 * RUPEE, asOf: "2026-11-30" };
const otherMasked = deposit({ ...bank, ...older, id: "4", number: "XXXXXXXXXX7719" });
const otherEnding = deposit({ ...bank, ...older, id: "5", number: "60411198765502" });
const fullSameEnd = deposit({ ...first, id: "6", number: "71922255667719", principal: 310_000 * RUPEE, balance: 344_007 * RUPEE });
const twoFull = deposit({ ...first, id: "7", number: "88833300005502", principal: 175_000 * RUPEE, balance: 194_197 * RUPEE });

test("the same deposit from both holders, with a full or a masked number, is one deposit", () => {
  expect(checkFamily(family([first, again, masked])).linkedTotal).toBe(first.balance);
});

test("different deposits that share the last four digits all stay", () => {
  for (const [a, b] of [[first, otherMasked], [first, fullSameEnd], [otherMasked, fullSameEnd], [otherEnding, twoFull]]) expect(sameAccount(a, b)).toBe("no");
  const all = [first, again, masked, otherMasked, otherEnding, fullSameEnd, twoFull];
  const five = [first, otherMasked, otherEnding, fullSameEnd, twoFull].reduce((s, a) => s + a.balance, 0);
  for (const order of [all, [...all].reverse()]) {
    const r = checkFamily(family(order));
    expect(r.linkedTotal).toBe(five);
    expect(r.maybeTwice).toBe(0);
  }
});
