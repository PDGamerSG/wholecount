import { describe, expect, test } from "vitest";
import { mergeTxns } from "@/engine/merge-history";
import { random } from "@/sim/random";
import type { Txn } from "@/engine/types";
import { txn } from "./helpers/family";

const bare = (ts: Txn[]) => ts.map((t) => `${t.date} ${t.amount} ${t.narration}`).sort();

describe("joining two fetches of one account", () => {
  const salary = txn("2026-05-01", 90_000_00, "SALARY CREDIT");
  const tea = () => txn("2026-05-02", -20_00, "UPI TEA STALL");

  test("an entry in both fetches is kept once, even when the bank gives it a new id", () => {
    expect(mergeTxns([salary], [{ ...salary, id: "another" }])).toHaveLength(1);
  });
  test("two real payments of the same amount on one day both stay", () => {
    expect(mergeTxns([tea(), tea()], [tea(), tea()])).toHaveLength(2);
    expect(mergeTxns([tea()], [tea(), tea()])).toHaveLength(2);
  });
  test("one id reused for different entries does not lose any of them", () => {
    expect(mergeTxns([{ ...salary, id: "0" }], [{ ...tea(), id: "0" }])).toHaveLength(2);
  });
  test("spacing and capitals in the bank text do not make a new entry", () => {
    expect(mergeTxns([salary], [{ ...salary, narration: "Salary  credit " }])).toHaveLength(1);
  });
  test("comes back in date order", () => {
    expect(mergeTxns([tea()], [salary]).map((t) => t.date)).toEqual(["2026-05-01", "2026-05-02"]);
  });

  test("for 300 random histories cut into overlapping fetches, in any order and repeated, the true history comes back", () => {
    for (let seed = 1; seed <= 300; seed++) {
      const r = random(seed);
      const days = Array.from({ length: 28 }, (_, i) => `2026-06-${String(i + 1).padStart(2, "0")}`);
      const truth = days.flatMap((d) => Array.from({ length: r.int(0, 3) }, () => txn(d, r.pick([-20_00, -20_00, 500_00]), r.pick(["UPI TEA", "UPI BUS"]))));
      const fetches = Array.from({ length: 4 }, () => { const a = r.int(0, 20); const to = days[Math.min(27, a + r.int(5, 20))]; return truth.filter((t) => t.date >= days[a] && t.date <= to).map((t) => ({ ...t, id: `f${r.int(0, 9)}` })); });
      const seen = truth.filter((t) => fetches.some((f) => f.some((x) => x.date === t.date)));
      const order = [...fetches, fetches[r.int(0, 3)]].sort(() => r.between(-1, 1));
      expect(bare(order.reduce((all, f) => mergeTxns(all, f), [] as Txn[]))).toEqual(bare(seen));
    }
  });
});
