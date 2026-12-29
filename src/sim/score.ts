import { checkFamily } from "@/engine/check";
import type { FindingKind } from "@/engine/types";
import { makeFamily, type Level, type MadeFamily, type Problem } from "./families";
import { simpleRules } from "./simple-rules";

export interface Raised { personId: string; id: string; kind: FindingKind; sure: boolean }
export type Method = (made: MadeFamily) => Raised[];

export const wholecount: Method = ({ family }) =>
  checkFamily(family).people.flatMap((p) => p.findings.filter((f) => f.verdict !== "explained").map((f) => ({ personId: p.personId, id: f.id, kind: f.kind, sure: f.verdict === "look" })));

export { simpleRules };

export interface Score {
  families: number;
  adults: number;
  planted: number;
  found: number;
  /** Raised as "look" with no planted problem behind it. */
  falseAlarms: number;
  /** Raised as "cannot tell" with no planted problem behind it. */
  extraQuestions: number;
  byProblem: Record<string, { planted: number; found: number }>;
  missed: string[];
  wrong: string[];
}

export function score(method: Method, families: MadeFamily[]): Score {
  const s: Score = { families: families.length, adults: 0, planted: 0, found: 0, falseAlarms: 0, extraQuestions: 0, byProblem: {}, missed: [], wrong: [] };
  families.forEach((made, i) => {
    s.adults += made.family.people.filter((p) => !p.guardianId).length;
    const raised = method(made);
    const used = new Set<Raised>();
    for (const p of made.planted) {
      const hits = raised.filter((r) => r.personId === p.personId && r.id.includes(p.idHas));
      hits.forEach((h) => used.add(h));
      const b = (s.byProblem[p.problem as Problem] ??= { planted: 0, found: 0 });
      b.planted++;
      s.planted++;
      if (hits.length) { b.found++; s.found++; } else s.missed.push(`#${i} ${p.personId} ${p.problem} (${p.idHas})`);
    }
    for (const r of raised) {
      if (used.has(r)) continue;
      if (r.sure) { s.falseAlarms++; s.wrong.push(`#${i} ${r.id}`); } else s.extraQuestions++;
    }
  });
  return s;
}

export const makeSet = (count: number, level: Level = "everyday"): MadeFamily[] => Array.from({ length: count }, (_, i) => makeFamily(1 + i, level));
