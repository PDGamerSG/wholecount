import type { Day, Paise, TaxCategory, TaxRow, TaxStatement } from "./types";

/**
 * Reads the yearly tax statement (AIS) in the layout the tax department's own utility uses.
 * The layout and the way the file is locked are documented by the MIT-licensed project
 * github.com/niladridasroy/itd-aisparser. Everything here runs on the person's own device.
 */

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** A fixed constant inside the tax department's public utility. It is not a secret. */
export const STATEMENT_PEPPER = "GQ39%*g";

export async function deriveKey(password: string, salt: Uint8Array<ArrayBuffer>, use: "encrypt" | "decrypt") {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: 1000 },
    base,
    { name: "AES-CBC", length: 256 },
    false,
    [use],
  );
}

const fromHex = (s: string) => Uint8Array.from(s.match(/../g)!, (h) => parseInt(h, 16));
const fromBase64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function openStatement(text: string, owner?: { pan: string; dateOfBirth: Day }): Promise<unknown> {
  const body = text.replace(/^\uFEFF/, "").trim();
  if (body.startsWith("{"))
    try {
      return JSON.parse(body);
    } catch {
      throw new Error("This file is damaged. Download it again.");
    }
  if (!/^[0-9a-f]{64}/i.test(body)) throw new Error("This is not a tax statement file. Choose the JSON download.");
  if (!owner) throw new Error("This file is locked. Enter the PAN and date of birth it belongs to.");

  const [y, m, d] = owner.dateOfBirth.split("-");
  const pan = owner.pan.trim();
  const iv = fromHex(body.slice(0, 32));
  const salt = fromHex(body.slice(32, 64));
  let locked: Uint8Array<ArrayBuffer>;
  try {
    locked = fromBase64(body.slice(64));
  } catch {
    throw new Error("This file is damaged. Download it again.");
  }
  for (const start of [pan.toLowerCase(), pan.toUpperCase()])
    for (const pepper of [STATEMENT_PEPPER, ""])
      try {
        const key = await deriveKey(`${start}${pepper}${d}${m}${y}`, salt, "decrypt");
        const plain = await crypto.subtle.decrypt({ name: "AES-CBC", iv }, key, locked);
        return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(plain));
      } catch {
        // Wrong combination. Try the next one.
      }
  throw new Error("The PAN or date of birth does not match this file.");
}

export function startYearFromFileName(name: string): number | undefined {
  const m = name.match(/(20\d\d)-\d\d/);
  return m ? Number(m[1]) : undefined;
}

const CATEGORIES: [RegExp, TaxCategory][] = [
  [/interest from savings/i, "savings_interest"],
  [/interest from deposit/i, "deposit_interest"],
  [/^dividend/i, "dividend"],
  [/^(purchase|sale) of securities/i, "securities_trade"],
];
/** Real sections that say nothing about where a family's accounts are. */
/** Sections that may point to an account even when their name is new to us. */
const MAY_SHOW_ACCOUNTS = /interest|deposit|dividend|securit|mutual|fund|share|bank|saving/i;
const NOT_ABOUT_ACCOUNTS = /salary|refund|payment of taxes|demand|foreign remittance|miscellaneous|rent|gst|business/i;

/** Undefined when the text is not a number. An empty cell is zero. */
const paise = (v: unknown): Paise | undefined => {
  const n = typeof v === "number" ? v : Number(String(v ?? "").replace(/[₹,\s]/g, ""));
  return Number.isFinite(n) ? Math.round(n * 100) : undefined;
};

/** Turns one table into plain objects keyed by column name. */
function table(grid: unknown): Json[] {
  if (!isObject(grid)) return [];
  const names = list(grid.columnLabel).map((c) => (isObject(c) ? String(c.name ?? "") : String(c)));
  return list(grid.columnData).map((row) => Object.fromEntries(list(row).map((cell, i) => [names[i] ?? `column ${i}`, cell])));
}

const pick = (row: Json, name: RegExp) => Object.entries(row).find(([k]) => name.test(k))?.[1];
const cleanName = (v: unknown) => String(v ?? "").replace(/\s*\([^)]*\)\s*$/, "").trim();

/** Undefined when no column looks like the amount, so the section can be reported as unread. */
function amountOf(row: Json, category: TaxCategory): Paise | undefined {
  if (category === "securities_trade") {
    if ([/market purchase/i, /market sales/i, /sales consideration/i].every((c) => pick(row, c) === undefined)) return undefined;
    const [bought, sold] = [paise(pick(row, /market purchase/i)), paise(pick(row, /market sales/i))];
    if (bought === undefined || sold === undefined) return undefined;
    const traded = bought + sold;
    return traded || paise(pick(row, /sales consideration/i));
  }
  const amount = pick(row, /(interest|dividend) amount|amount paid/i) ?? pick(row, /^amount/i);
  return amount === undefined ? undefined : paise(amount);
}

export function readStatement(file: unknown, startYear: number): { statement: TaxStatement; notRead: string[] } {
  const partB = isObject(file) ? file.partB : undefined;
  if (!isObject(partB) || !Array.isArray(partB.sections))
    throw new Error("This is not a tax statement file. Choose the JSON download.");

  const rows: TaxRow[] = [];
  const notRead = new Set<string>();
  let incomplete = false;
  const visit = (section: unknown) => {
    if (!isObject(section)) return;
    for (const element of list(section.elements)) {
      if (!isObject(element)) continue;
      const title = String(element.title ?? "").trim();
      const category = CATEGORIES.find(([p]) => p.test(title))?.[1];
      if (!category) {
        if (title && !NOT_ABOUT_ACCOUNTS.test(title)) {
          notRead.add(title);
          if (MAY_SHOW_ACCOUNTS.test(title)) incomplete = true;
        }
        continue;
      }
      const reporter = cleanName(pick(table(element.l1)[0] ?? {}, /information source/i));
      for (const row of table(element.l2)) {
        const amount = amountOf(row, category);
        if (amount === undefined) {
          notRead.add(title);
          incomplete = true;
          continue;
        }
        if (amount <= 0) continue;
        const number = String(pick(row, /account number|client id/i) ?? "").trim();
        rows.push({
          id: `t${rows.length + 1}`,
          category,
          source: String(element.l1Src ?? "").includes("TDS") ? "tds" : "report",
          reporter,
          accountNumber: number || undefined,
          amount,
        });
      }
    }
    list(section.subSections).forEach(visit);
  };
  partB.sections.forEach(visit);
  return { statement: { startYear, rows, ...(incomplete ? { incomplete } : {}) }, notRead: [...notRead] };
}
