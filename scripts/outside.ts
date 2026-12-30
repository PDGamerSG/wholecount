import { makeOutsideFamily } from "../src/outside/families";
import { scoreOutside, type OutsideScore } from "../src/sim/outside-score";

/** Scores the families written without sight of the engine. Add --why to list what went wrong. */
const cases = Array.from({ length: 100 }, (_, i) => makeOutsideFamily(i + 1));
for (const method of ["simple rules", "wholecount"] as const) {
  const { missedList, falseList, byProblem, ...s }: OutsideScore = scoreOutside(cases, method);
  console.log(method, JSON.stringify(s));
  for (const [what, b] of Object.entries(byProblem)) console.log("  ", what.padEnd(36), JSON.stringify(b));
  if (process.argv.includes("--why") && method === "wholecount") {
    const kinds = new Map<string, string[]>();
    for (const f of falseList) kinds.set(f.replace(/#\d+ /, "").replace(/\d+/g, "N").slice(0, 150), [...(kinds.get(f.replace(/#\d+ /, "").replace(/\d+/g, "N").slice(0, 150)) ?? []), f]);
    console.log("false alarms:", falseList.length);
    for (const [, v] of [...kinds].sort((a, b) => b[1].length - a[1].length).slice(0, 14)) console.log("  ", v.length, v[0].slice(0, 260));
    console.log("missed:", missedList.slice(0, 20));
  }
}
