import { expect, test } from "vitest";
import { interestInYear } from "@/engine/interest";
import type { LinkedAccount } from "@/engine/types";

const L = 100_000_00;
const fd = (o: Partial<LinkedAccount>): LinkedAccount => ({
  id: "d", kind: "deposit", institution: "SBI", holderIds: ["dad"], balance: 10 * L,
  principal: 10 * L, ratePct: 7, openedOn: "2025-04-01", maturesOn: "2027-04-01", ...o,
});

test("a deposit held all year earns the quarterly compounded rate", () => {
  // 10,00,000 x (1 + 0.07/4)^4 - 10,00,000 = 71,859.03
  expect(Math.abs(interestInYear(fd({}), 2025) - 71_859_03)).toBeLessThan(50_00);
});

test("only the days inside the year count", () => {
  const half = interestInYear(fd({ openedOn: "2025-10-01" }), 2025);
  expect(half).toBeGreaterThan(34_000_00);
  expect(half).toBeLessThan(36_000_00);
});

test("interest stops when the deposit matures or closes", () => {
  const matured = interestInYear(fd({ openedOn: "2024-04-01", maturesOn: "2025-07-01" }), 2025);
  const closed = interestInYear(fd({ openedOn: "2024-04-01", closedOn: "2025-07-01" }), 2025);
  expect(matured).toBe(closed);
  expect(matured).toBeLessThan(20_000_00);
});

test("a deposit outside the year earns nothing in it", () => {
  expect(interestInYear(fd({ openedOn: "2026-05-01" }), 2025)).toBe(0);
  expect(interestInYear(fd({ openedOn: "2020-01-01", closedOn: "2024-01-01" }), 2025)).toBe(0);
});
