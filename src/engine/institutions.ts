/** Names the same institution is known by. Order matters: the first match wins. */
const KNOWN: [RegExp, string][] = [
  [/\b(life|insurance|assurance)\b/, ""],
  [/\b(mutual fund|asset management|amc|securities|cards?|prudential|finance|financial|finserv)\b/, ""],
  [/\bstate bank of india\b|^sbi( bank)?$/, "sbi"],
  [/\bhdfc bank\b|^hdfc$/, "hdfc bank"],
  [/\bicici bank\b|^icici$/, "icici bank"],
  [/\baxis bank\b/, "axis bank"],
  [/\bkotak mahindra bank\b|^kotak( bank)?$/, "kotak bank"],
  [/\bpunjab national bank\b|^pnb$/, "pnb"],
  [/\bbank of baroda\b|^bob$/, "bank of baroda"],
  [/\bcorporation bank\b/, "corporation bank"],
  [/\bdepartment of posts?\b|\bindia posts?\b|\bpost office\b|\bpost ?master\b/, "india post"],
];

const NOISE = /\b(the|ltd|limited|pvt|private|co|company|corporation|corp|cppc|branch|head office|tds cell|tds|india pvt)\b/g;

/** One key per institution, or "" when there is no usable name. */
export function institutionKey(name: string): string {
  const s = name
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/co-?\s?op(erative)?\b/g, "cooperative")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  for (const [pattern, key] of KNOWN) {
    if (!pattern.test(s)) continue;
    if (key) return key;
    break;
  }
  return s.replace(NOISE, " ").replace(/\s+/g, " ").trim();
}

export function sameInstitution(a: string, b: string): boolean {
  const key = institutionKey(a);
  return key !== "" && key === institutionKey(b);
}

const visibleTail = (n?: string) => n?.replace(/[\s-]/g, "").match(/\d+$/)?.[0] ?? "";

/** Compares only the digits both sides show. Fewer than four shared digits proves nothing. */
export function sameAccountNumber(a?: string, b?: string): "yes" | "no" | "unknown" {
  const x = visibleTail(a);
  const y = visibleTail(b);
  const shared = Math.min(x.length, y.length);
  if (shared < 4) return "unknown";
  return x.slice(-shared) === y.slice(-shared) ? "yes" : "no";
}

const SHOWN: Record<string, string> = {
  "corporation bank": "Corporation Bank",   sbi: "State Bank of India", "hdfc bank": "HDFC Bank", "icici bank": "ICICI Bank", "axis bank": "Axis Bank",
  "kotak bank": "Kotak Mahindra Bank", pnb: "Punjab National Bank", "bank of baroda": "Bank of Baroda", "india post": "India Post",
};
const SHORT = new Set(["dbs", "sbi", "hdfc", "icici", "itc", "ongc", "ntpc", "lic", "tcs", "cdsl", "nsdl", "idfc", "rbl", "iob", "uco", "l&t"]);

/** A name people recognise, from the capitals and codes official records use. */
export function displayName(name: string): string {
  const known = SHOWN[institutionKey(name)];
  if (known) return known;
  return name
    .replace(/\s*\([^)]*\)/g, "")
    .replace(/^the\s+/i, "")
    .replace(/\s+(ltd|limited|pvt|private)\b\.?/gi, "")
    .trim()
    .split(/\s+/)
    .map((w) => (SHORT.has(w.toLowerCase()) ? w.toUpperCase() : /^(of|and|the)$/i.test(w) ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase()))
    .join(" ")
    .replace(/^./, (c) => c.toUpperCase());
}

export const visibleDigits = (n?: string): number => visibleTail(n).length;

export const lastFour = (n?: string): string => visibleTail(n).slice(-4);

/** Banks that merged. Old names keep appearing in records, usually with old account numbers. */
const MERGED: Record<string, string> = {
  "laxmi vilas bank": "dbs bank", "lakshmi vilas bank": "dbs bank",
  "vijaya bank": "bank of baroda", "dena bank": "bank of baroda",
  "oriental bank of commerce": "pnb", "united bank of india": "pnb",
  "syndicate bank": "canara bank", "allahabad bank": "indian bank",
  "andhra bank": "union bank of india", "corporation bank": "union bank of india",
  "citibank": "axis bank",
};

/** The bank an old name now belongs to, if it merged. */
export const mergedInto = (name: string): string | undefined => MERGED[institutionKey(name)];

/** One is the other's name from before a merger. Records on either side can still use the old name. */
export const sameAfterMerger = (a: string, b: string): boolean => {
  const [x, y] = [institutionKey(a), institutionKey(b)];
  return x !== y && (MERGED[x] ?? x) === (MERGED[y] ?? y);
};
