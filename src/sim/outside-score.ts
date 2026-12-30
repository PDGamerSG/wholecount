import { checkFamily } from "@/engine/check";
import { institutionKey, lastFour, sameAfterMerger } from "@/engine/institutions";
import { insurerKey } from "@/engine/narration";
import type { Family, Finding } from "@/engine/types";
import type { Expected, OutsideCase } from "@/outside/families";
import { simpleRules } from "./simple-rules";

/**
 * Scores the families in src/outside, which were written without sight of the engine. Stricter than score.ts: one finding answers one planted problem,
 * it must name the right person, kind and institution, and alerts are counted apart from questions.
 */
export interface OutsideScore {
  families: number; planted: number; alerts: number; questions: number; missed: number;
  falseAlarms: number; extraQuestions: number; totalsRight: number;
  byProblem: Record<string, { planted: number; alerts: number; questions: number }>;
  missedList: string[]; falseList: string[];
}

interface Raised { personId: string; kind: Finding["kind"]; sure: boolean; text: string; institution: string; amount?: number; label: string }

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

function ours(family: Family): Raised[] {
  return checkFamily(family).people.flatMap((p) => p.findings.filter((f) => f.verdict !== "explained").map((f) => ({ personId: p.personId, kind: f.kind, sure: f.verdict === "look", institution: f.institution, text: `${f.institution} ${f.title} ${f.why} ${f.id}`, amount: f.amount, label: `${f.id} | ${f.title} | ${f.why}` })));
}

/** The quick version only knows institution names, so its ids carry the text to match on. */
const simple = (family: Family): Raised[] =>
  simpleRules({ family, planted: [], ordinary: [] }).map((r) => {
    const loan = r.kind === "loan" ? family.outside[r.personId].credit!.loans.find((l) => r.id.endsWith(l.id)) : undefined;
    const deposit = r.id.includes("maturity:") ? family.accounts.find((a) => r.id.endsWith(a.id)) : undefined;
    return { personId: r.personId, kind: r.kind, sure: true, institution: "", text: `${r.id} ${loan?.lender ?? ""} ${deposit?.institution ?? ""}`, label: r.id };
  });

/** Does this text concern what the case planted? Each kind is recognised by the detail that identifies it. */
function about(p: Expected, text: string, institution: string): boolean {
  const t = squash(text);
  const digits = lastFour(p.ends);
  // A demat account is known by its number. The depository's name is the same for everyone.
  if (/demat/.test(p.what)) return t.includes("demat") && t.includes(digits);
  if (/insurance|\blic\b|\blife\b/i.test(p.institution)) return t.includes(insurerKey(p.institution));
  // A finding may use the name a bank had before it merged.
  if (institution && sameAfterMerger(p.institution, institution) && (p.kind === "income" || (digits && text.includes(`ending ${digits}`)))) return true;
  const named = [squash(p.institution), squash(institutionKey(p.institution))].some((n) => n.length > 2 && t.includes(n));
  return named && (!digits || !/ending \d{4}/.test(text) || text.includes(digits));
}

export function scoreOutside(cases: OutsideCase[], method: "wholecount" | "simple rules"): OutsideScore {
  const s: OutsideScore = { families: cases.length, planted: 0, alerts: 0, questions: 0, missed: 0, falseAlarms: 0, extraQuestions: 0, totalsRight: 0, byProblem: {}, missedList: [], falseList: [] };
  cases.forEach((c, i) => {
    const raised = method === "wholecount" ? ours(c.family) : simple(c.family);
    const total = method === "wholecount" ? checkFamily(c.family).linkedTotal : c.family.accounts.reduce((n, a) => n + a.balance, 0);
    if (total === c.trueTotal) s.totalsRight++;
    const used = new Set<Raised>();
    for (const p of c.problems) {
      const fits = raised.filter((r) => !used.has(r) && r.personId === p.personId && r.kind === p.kind && about(p, r.text, r.institution));
      const hit = fits.sort((a, b) => Number(b.sure) - Number(a.sure) || Math.abs((a.amount ?? 0) - (p.amount ?? 0)) - Math.abs((b.amount ?? 0) - (p.amount ?? 0)))[0];
      const b = (s.byProblem[p.what] ??= { planted: 0, alerts: 0, questions: 0 });
      s.planted++; b.planted++;
      if (!hit) { s.missed++; s.missedList.push(`#${i} ${p.personId} ${p.what} ${p.institution} ${p.ends ?? ""} ${p.amount ?? ""}`); continue; }
      used.add(hit);
      if (hit.sure) { s.alerts++; b.alerts++; } else { s.questions++; b.questions++; }
    }
    for (const r of raised) if (!used.has(r)) { if (r.sure) { s.falseAlarms++; s.falseList.push(`#${i} ${r.label}`); } else s.extraQuestions++; }
  });
  return s;
}
