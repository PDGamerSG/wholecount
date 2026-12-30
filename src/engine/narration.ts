import type { Txn } from "./types";

const CHANNEL = /\b(neft|rtgs|imps|upi|ach|nach|ecs|dr|cr|d|to|from|by|transfer|trf|billpay|bill|payment|pay|premium|emi|si|autopay)\b/g;
const COMMON = new Set(["the", "bank", "finance", "financial", "services", "service", "india", "ltd", "limited", "pvt", "private", "company", "co", "and", "of", "payment", "payments"]);

const words = (s: string) => s.toLowerCase().replace(/[^a-z ]/g, " ").replace(CHANNEL, " ").split(/\s+/).filter(Boolean);

/** Who a payment went to, without channel words, dates and reference numbers. */
export const payeeKey = (narration: string): string => words(narration).join("");

/** True when the bank text names this company, even when squeezed: "QUICKMONEY FIN". */
export function mentions(narration: string, company: string): boolean {
  const key = company.toLowerCase().replace(/\([^)]*\)/g, "").replace(/[^a-z ]/g, " ").split(/\s+/).filter((w) => w && !COMMON.has(w)).slice(0, 2).map((w) => w.replace(/s$/, "")).join("");
  if (key.length < 3) return false;
  return narration.toLowerCase().replace(/[^a-z]/g, "").includes(key);
}

const LIFE_INSURER =
  /\blic\b|life insurance corp|\b(hdfc|sbi|max|axis max|kotak|bajaj( allianz)?|star union dai ichi|canara hsbc|indiafirst|aegon|bandhan|shriram|edelweiss|bharti axa)\s*life\b|\btata aia\b|\bicici pru(dential)? life|\bpnb metlife\b|birla sun life ins|\b[a-z]+ life ins(urance)?\b|\blife ins(urance)?\b/i;

/** Fund houses share their names with insurers. */
const FUND = /\bmutual fund\b|\bmf\b|\bsip\b|\bamc\b|\bfund\b/i;

export const isLifeInsurer = (t: Txn): boolean => t.amount < 0 && LIFE_INSURER.test(t.narration) && !FUND.test(t.narration);

/** One key per insurer, so "LIC OF INDIA PREMIUM" and "ECS LIC 8812" are the same. */
export function insurerKey(narration: string): string {
  return (narration.match(LIFE_INSURER)?.[0] ?? narration).toLowerCase().replace(/[^a-z]/g, "").replace(/insurance.*|ins$/, "");
}

/** The insurer's name as people know it, or the bank's own words when we cannot tell. */
export function insurerName(narration: string): string {
  const found = narration.match(LIFE_INSURER)?.[0]?.replace(/\s+ins(urance)?.*$/i, "").trim();
  if (!found) return narration;
  return found.split(/\s+/).map((w) => (/^(lic|hdfc|sbi|pnb|aia|icici)$/i.test(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1).toLowerCase())).join(" ");
}
