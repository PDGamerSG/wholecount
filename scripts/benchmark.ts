import { mkdirSync, writeFileSync } from "node:fs";
import { makeSet, score, simpleRules, wholecount, type Score } from "../src/sim/score";

const sets = { "Everyday families": makeSet(200), "Hard families": makeSet(100, "hard"), "Unseen families": makeSet(100, "unseen") };
const pct = (a: number, b: number) => (b ? `${((100 * a) / b).toFixed(1)}%` : "-");
const line = (name: string, s: Score) =>
  `| ${name} | ${s.found}/${s.planted} (${pct(s.found, s.planted)}) | ${s.falseAlarms} (${(s.falseAlarms / s.families).toFixed(2)} per family) | ${s.extraQuestions} (${(s.extraQuestions / s.families).toFixed(2)} per family) |`;

const out: string[] = ["# Benchmark", "", "Made-up families with known, planted problems. Run it with `pnpm benchmark`.", ""];
const json: Record<string, unknown> = {};
for (const [name, families] of Object.entries(sets)) {
  const start = performance.now();
  const ours = score(wholecount, families);
  const ms = (performance.now() - start) / families.length;
  const simple = score(simpleRules, families);
  json[name] = { wholecount: ours, simpleRules: simple, msPerFamily: Number(ms.toFixed(2)) };
  out.push(`## ${name}`, "", `${families.length} families, ${ours.adults} adults, ${ours.planted} planted problems. ${ms.toFixed(1)} ms per family.`, "",
    "| Method | Problems found | False alarms | Extra questions |", "|---|---|---|---|", line("Simple rules", simple), line("Wholecount", ours), "",
    "| Problem | Planted | Simple rules | Wholecount |", "|---|---|---|---|",
    ...Object.keys(ours.byProblem).sort().map((p) => `| ${p} | ${ours.byProblem[p].planted} | ${simple.byProblem[p].found} | ${ours.byProblem[p].found} |`), "");
  console.log(name, { found: `${ours.found}/${ours.planted}`, falseAlarms: ours.falseAlarms, extra: ours.extraQuestions }, "simple", { found: `${simple.found}/${simple.planted}`, falseAlarms: simple.falseAlarms });
  if (process.argv.includes("--why")) { console.log("missed", ours.missed.slice(0, 12)); console.log("wrong", ours.wrong.slice(0, 25)); }
}
mkdirSync("results", { recursive: true });
writeFileSync("results/benchmark.json", JSON.stringify(json, null, 1) + "\n");
writeFileSync("results/benchmark.md", out.join("\n"));
