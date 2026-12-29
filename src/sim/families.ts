import type { CreditReport, Family, LinkedAccount, Loan, Paise, Person, TaxRow, Txn } from "@/engine/types";
import { random, type Random } from "./random";

/**
 * Makes families with known, planted problems and ordinary events that only look like problems.
 * It does not import any engine logic: interest, names and bank text are produced separately,
 * so a mistake in the engine is not hidden by the same mistake here.
 */

export type Problem =
  | "deposit at a linked bank" | "deposit at a new bank" | "savings account" | "demat account" | "shares"
  | "unknown loan" | "new insurance policy" | "missing proceeds" | "unknown payee";

export interface Planted {
  personId: string;
  problem: Problem;
  /** Text that must appear in the finding's id, so a finding only counts for its own problem. */
  idHas: string;
}

export interface MadeFamily {
  family: Family;
  planted: Planted[];
  ordinary: string[];
}

const TODAY = "2026-12-20";
const YEAR = 2025;
const RUPEE = 100;
const DAY = 86_400_000;
const plus = (d: string, n: number) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);
const gap = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / DAY;
const round = (r: number, to = 1) => Math.round(r / to) * to * RUPEE;

/** [name in the app, names in official records, engine-independent id text] */
const BANKS: [string, string[], string][] = [
  ["State Bank of India", ["STATE BANK OF INDIA (MUMS12345A)", "STATE BANK OF INDIA, CPPC", "State Bank of India"], "sbi"],
  ["HDFC Bank", ["HDFC BANK LIMITED (AAACH2702H.AZ1)", "HDFC BANK LTD"], "hdfc bank"],
  ["ICICI Bank", ["ICICI BANK LIMITED", "ICICI BANK LTD (AAACI1195H.X)"], "icici bank"],
  ["Axis Bank", ["AXIS BANK LIMITED"], "axis bank"],
  ["Kotak Mahindra Bank", ["KOTAK MAHINDRA BANK LIMITED"], "kotak bank"],
  ["Canara Bank", ["CANARA BANK", "CANARA BANK (BLRC01234F)"], "canara bank"],
  ["Cosmos Cooperative Bank", ["THE COSMOS CO-OPERATIVE BANK LTD.", "COSMOS CO-OP BANK LTD"], "cosmos cooperative bank"],
  ["Federal Bank", ["THE FEDERAL BANK LIMITED"], "federal bank"],
];
const SHARES: [string, string][] = [["ITC Ltd", "ITC LIMITED"], ["Infosys", "INFOSYS LIMITED"], ["Coal India", "COAL INDIA LIMITED"], ["NTPC", "NTPC LIMITED"], ["Power Grid", "POWER GRID LTD"], ["Hindustan Unilever", "HINDUSTAN UNILEVER LIMITED"], ["ONGC", "ONGC LTD"]];
const LENDERS: [string, string[]][] = [
  ["HDFC BANK LIMITED", ["ACH D- HDFC BANK LOAN 8812", "EMI HDFC BANK LTD"]],
  ["BAJAJ FINANCE LIMITED", ["ACH D- BAJAJ FINANCE LTD", "NACH BAJAJFIN 2210"]],
  ["TATA CAPITAL LIMITED", ["ACH TATA CAPITAL LTD"]],
  ["MUTHOOT FINCORP LTD", ["MUTHOOT FINCORP EMI"]],
];
const STRANGE_LENDERS = ["QUICKRUPEE FINTECH PVT LTD", "NAVDHAN CREDIT LIMITED", "SWIFTCASH FINANCE LTD", "LENDKART DIGITAL PVT LTD"];
const INSURERS = ["HDFC LIFE INSURANCE CO", "LIC OF INDIA", "SBI LIFE INSURANCE", "MAX LIFE INSURANCE", "ICICI PRU LIFE", "TATA AIA LIFE"];
const INSURER_ID: Record<string, string> = { "HDFC LIFE INSURANCE CO": "hdfclife", "LIC OF INDIA": "lic", "SBI LIFE INSURANCE": "sbilife", "MAX LIFE INSURANCE": "maxlife", "ICICI PRU LIFE": "icicipru", "TATA AIA LIFE": "tataaia" };
const STRANGERS = ["SUNRISE TRADERS", "GREENFIELD REALTY", "VISHAL ENTERPRISES", "OMEGA CONSULTANTS"];

/** Quarter-by-quarter interest, written as a loop to stay separate from the engine's formula. */
function earned(principal: Paise, rate: number, from: string, to: string): Paise {
  let value = principal;
  let days = gap(from, to);
  while (days > 0) {
    const step = Math.min(days, 91.25);
    value += (value * rate * step) / 36500;
    days -= step;
  }
  return Math.round(value - principal);
}

function earnedInYear(a: LinkedAccount): Paise {
  const start = `${YEAR}-04-01`;
  const end = [a.closedOn ?? "9999", a.maturesOn!, `${YEAR + 1}-04-01`].sort()[0];
  const upTo = (d: string) => (d > a.openedOn! ? earned(a.principal!, a.ratePct!, a.openedOn!, d) : 0);
  return Math.max(0, upTo(end) - upTo(start < a.openedOn! ? a.openedOn! : start));
}

/** When a deposit ends, its money arrives in the bank. */
function payOut(m: Maker, bank: LinkedAccount, d: LinkedAccount) {
  bank.txns!.push(m.txn(plus(d.closedOn!, 1), d.principal! + earned(d.principal!, d.ratePct!, d.openedOn!, d.closedOn!), "FD CLOSURE PROCEEDS"));
}

class Maker {
  accounts: LinkedAccount[] = [];
  tax: Record<string, TaxRow[]> = {};
  loans: Record<string, Loan[]> = {};
  planted: Planted[] = [];
  ordinary: string[] = [];
  private n = 0;
  constructor(readonly r: Random, readonly people: Person[]) {}

  id = (p: string) => `${p}${++this.n}`;
  masked = (n: string) => "X".repeat(n.length - 4) + n.slice(-4);
  txn = (date: string, amount: Paise, narration: string): Txn => ({ id: this.id("x"), date, amount: Math.round(amount), narration });
  report(personId: string, row: Omit<TaxRow, "id" | "source">, source: TaxRow["source"] = "report") {
    (this.tax[personId] ??= []).push({ ...row, source, id: this.id("t") });
  }
  plant(personId: string, problem: Problem, idHas: string) {
    this.planted.push({ personId, problem, idHas });
  }

  savings(holderIds: string[], bank = this.r.pick(BANKS), linked = true): LinkedAccount & { bank: (typeof BANKS)[number] } {
    const number = this.r.digits(12);
    const a: LinkedAccount = { id: this.id("sb"), kind: "savings", institution: bank[0], number: this.masked(number), holderIds, balance: round(this.r.between(40_000, 600_000)), coverage: { from: "2025-04-01", to: TODAY }, txns: [] };
    for (let m = 0; m < 20; m++) {
      const month = plus("2025-04-03", m * 30.4);
      a.txns!.push(this.txn(month, round(this.r.between(60_000, 180_000)), "SALARY CREDIT"), this.txn(plus(month, 2), -round(this.r.between(15_000, 24_000)), "UPI HOUSE RENT"), this.txn(plus(month, 9), -round(this.r.between(500, 9_000)), this.r.pick(["UPI GROCERY", "UPI SWIGGY", "POS PETROL", "ATM CASH"])));
    }
    if (linked) this.accounts.push(a);
    this.report(holderIds[0], { category: "savings_interest", reporter: this.r.pick(bank[1]), accountNumber: number, amount: round(this.r.between(600, 14_000)) });
    return Object.assign(a, { bank });
  }

  deposit(holderIds: string[], bank: (typeof BANKS)[number], o: Partial<LinkedAccount> = {}, linked = true): LinkedAccount {
    const openedOn = o.openedOn ?? plus("2024-06-01", this.r.int(0, 500));
    const a: LinkedAccount = {
      id: this.id("fd"), kind: "deposit", institution: bank[0], number: this.masked(this.r.digits(11)), holderIds, balance: 0,
      principal: round(this.r.between(100_000, 1_500_000), 5000), ratePct: Math.round(this.r.between(6, 8) * 20) / 20, openedOn, maturesOn: plus(openedOn, 365 * this.r.int(3, 5)), ...o,
    };
    a.balance = a.principal!;
    if (linked) this.accounts.push(a);
    return a;
  }

  /** The bank adds up its deposits per person and reports them, sometimes also as tax deducted. */
  reportDeposits(all: { a: LinkedAccount; bank: (typeof BANKS)[number] }[]) {
    const groups = new Map<string, { person: string; bank: (typeof BANKS)[number]; total: Paise }>();
    for (const { a, bank } of all) {
      const holder = this.people.find((p) => p.id === a.holderIds[0])!;
      const person = holder.guardianId ?? holder.id;
      const g = groups.get(person + bank[2]) ?? { person, bank, total: 0 };
      g.total += earnedInYear(a);
      groups.set(person + bank[2], g);
    }
    for (const { person, bank, total } of groups.values()) {
      if (total < 100 * RUPEE) continue;
      const amount = Math.round(total * this.r.between(0.985, 1.01));
      this.report(person, { category: "deposit_interest", reporter: this.r.pick(bank[1]), amount });
      if (amount > 50_000 * RUPEE || this.r.chance(0.3))
        for (let q = 0; q < 4; q++) this.report(person, { category: "deposit_interest", reporter: this.r.pick(bank[1]), amount: Math.round(amount / 4) }, "tds");
    }
  }

  loan(personId: string, o: Partial<Loan>): Loan {
    const sanctioned = o.sanctioned ?? round(this.r.between(100_000, 900_000), 10_000);
    const l: Loan = { id: this.id("ln"), lender: "", type: "personal", openedOn: plus("2025-06-01", this.r.int(0, 400)), sanctioned, outstanding: Math.round(sanctioned * this.r.between(0.4, 0.95)), emi: Math.round((sanctioned * 0.0345) / 100) * 100, role: "borrower", ...o };
    (this.loans[personId] ??= []).push(l);
    return l;
  }
  repay(l: Loan, bank: LinkedAccount, text: string) {
    for (let d = plus(l.openedOn, 32); d < TODAY; d = plus(d, 30.4)) if (d >= bank.coverage!.from) bank.txns!.push(this.txn(d, -l.emi!, text));
  }

  build(): MadeFamily {
    const reports: Record<string, CreditReport> = Object.fromEntries(this.people.filter((p) => !p.guardianId).map((p) => [p.id, { asOf: TODAY, loans: this.loans[p.id] ?? [] }]));
    for (const a of this.accounts) a.txns?.sort((x, y) => (x.date < y.date ? -1 : 1));
    return {
      family: { people: this.people, accounts: this.accounts, outside: Object.fromEntries(Object.keys(reports).map((id) => [id, { credit: reports[id], tax: { startYear: YEAR, rows: this.tax[id] ?? [] } }])) },
      planted: this.planted, ordinary: this.ordinary,
    };
  }
}

const PEOPLE: Person[] = [
  { id: "me", name: "Self", relation: "You" }, { id: "spouse", name: "Spouse", relation: "Spouse" },
  { id: "dad", name: "Dad", relation: "Father" }, { id: "mum", name: "Mum", relation: "Mother" },
  { id: "kid", name: "Child", relation: "Child", guardianId: "me" },
];

/**
 * "hard": awkward ordinary events. The first run found two weaknesses, which were then fixed.
 * "unseen": written after the engine was finished, and not used to change it.
 */
export type Level = "everyday" | "hard" | "unseen";

export function makeFamily(seed: number, level: Level = "everyday"): MadeFamily {
  const r = random(seed * 7919 + { everyday: 0, hard: 1_000_003, unseen: 2_000_029 }[level]);
  const m = new Maker(r, r.chance(0.5) ? PEOPLE : PEOPLE.filter((p) => p.id !== "kid"));
  const adults = m.people.filter((p) => !p.guardianId).map((p) => p.id);
  const deposits: { a: LinkedAccount; bank: (typeof BANKS)[number] }[] = [];

  for (const who of adults) {
    const usedBanks: (typeof BANKS)[number][] = [];
    const freshBank = () => { const b = r.pick(BANKS.filter((x) => !usedBanks.includes(x))); usedBanks.push(b); return b; };
    const main = m.savings([who], freshBank());
    if (r.chance(0.25)) m.savings([who, r.pick(adults.filter((a) => a !== who))], freshBank());

    const depositBank = r.chance(0.6) ? main.bank : freshBank();
    for (let i = r.int(0, 3); i > 0; i--) deposits.push({ a: m.deposit([who], depositBank), bank: depositBank });
    if (r.chance(0.15)) { m.ordinary.push("joint deposit"); const b = freshBank(); deposits.push({ a: m.deposit([who, r.pick(adults.filter((a) => a !== who))], b), bank: b }); }
    if (r.chance(0.15)) { m.ordinary.push("closed during the year"); const b = freshBank(); const d = m.deposit([who], b, { openedOn: "2024-02-10", closedOn: plus("2025-06-01", r.int(0, 200)) }); deposits.push({ a: d, bank: b }); payOut(m, main, d); }

    // Shares
    if (r.chance(0.6)) {
      const held = SHARES.filter(() => r.chance(0.4));
      const client = r.digits(16);
      m.accounts.push({ id: m.id("dm"), kind: "demat", institution: "CDSL", number: m.masked(client), holderIds: [who], balance: round(r.between(1e5, 2e6)), holdings: held.map((h) => h[0]) });
      for (const h of held) m.report(who, { category: "dividend", reporter: h[1], amount: round(r.between(200, 9_000)) });
      if (r.chance(0.5)) m.report(who, { category: "securities_trade", reporter: "CDSL", accountNumber: client, amount: round(r.between(1e4, 5e5)) });
      if (r.chance(0.06)) {
        const extra = SHARES.find((s) => !held.includes(s));
        if (extra) { m.report(who, { category: "dividend", reporter: extra[1], amount: round(r.between(500, 9_000)) }); m.plant(who, "shares", "dividend:unmatched"); }
      }
    }
    if (r.chance(0.06)) { const c = r.digits(16); m.report(who, { category: "securities_trade", reporter: "NSDL", accountNumber: c, amount: round(r.between(1e4, 5e5)) }); m.plant(who, "demat account", `demat:${c.slice(-4)}`); }

    // Accounts nobody linked
    if (r.chance(0.12)) { const b = freshBank(); deposits.push({ a: m.deposit([who], b, { openedOn: "2024-08-01" }, false), bank: b }); m.plant(who, "deposit at a new bank", `deposit:${b[2]}`); }
    else if (r.chance(0.12) && deposits.some((d) => d.a.holderIds[0] === who && d.bank === depositBank && earnedInYear(d.a) > 0)) { deposits.push({ a: m.deposit([who], depositBank, { openedOn: "2024-08-01" }, false), bank: depositBank }); m.plant(who, "deposit at a linked bank", `deposit:${depositBank[2]}`); }
    if (r.chance(0.1)) { const s = m.savings([who], freshBank(), false); m.plant(who, "savings account", `savings:${s.bank[2]}:${s.number!.slice(-4)}`); }

    // Loans
    if (r.chance(0.4)) {
      const [lender, texts] = r.pick(LENDERS);
      const type = r.pick(["personal", "home", "vehicle", "consumer"] as const);
      const l = m.loan(who, { lender, type, openedOn: r.chance(0.5) ? plus("2022-01-01", r.int(0, 1000)) : plus("2025-06-01", r.int(0, 400)) });
      if (type === "personal" && l.openedOn > "2025-04-05") main.txns!.push(m.txn(plus(l.openedOn, r.int(0, 4)), l.sanctioned * r.between(0.93, 1), `NEFT ${lender}`));
      m.repay(l, main, r.chance(0.25) ? "NACH DR RAZORPAY" : r.pick(texts));
      m.ordinary.push("repaid loan");
    }
    if (r.chance(0.3)) { const l = m.loan(who, { lender: "SBI CARDS AND PAYMENT SERVICES LTD", type: "card", openedOn: "2021-05-05", emi: undefined }); for (let k = 0; k < 6; k++) main.txns!.push(m.txn(plus("2026-05-11", k * 30), -round(r.between(2_000, 40_000)), "BILLPAY SBI CARDS")); void l; m.ordinary.push("card"); }
    if (r.chance(0.08)) { m.loan(who, { lender: r.pick(STRANGE_LENDERS), type: "home", role: "guarantor" }); m.ordinary.push("guarantor"); }
    if (r.chance(0.09)) { const l = m.loan(who, { lender: r.pick(STRANGE_LENDERS), type: r.pick(["personal", "consumer"] as const) }); m.plant(who, "unknown loan", `loan:${l.id}`); }

    // A deposit that matured recently, and what happened to the money
    if (r.chance(0.45)) {
      const end = plus("2026-09-01", r.int(0, 80));
      const d = m.deposit([who], main.bank, { openedOn: plus(end, -365), maturesOn: end, closedOn: end, principal: round(r.between(150_000, 900_000), 10_000) });
      deposits.push({ a: d, bank: main.bank });
      const interest = earned(d.principal!, d.ratePct!, d.openedOn!, end);
      const proceeds = d.principal! + Math.round(interest * r.pick([1, 0.9]));
      const arrive = plus(end, r.int(0, 3));
      const out = plus(arrive, r.int(1, 9));
      const what = r.pick(["stays", "renewed", "moved", "renewal premium", "known payee", "new policy", "missing", "stranger"] as const);
      if (what !== "missing" && what !== "renewed") main.txns!.push(m.txn(arrive, proceeds, r.pick(["FD MATURITY PROCEEDS", "TD CLOSURE", "BY FD PRIN AND INT"])));
      const insurer = r.pick(INSURERS);
      const spend = Math.round((proceeds * r.between(0.7, 1)) / 100_000) * 100_000;
      if (what === "renewed") m.deposit([who], main.bank, { openedOn: end, maturesOn: plus(end, 365), principal: proceeds });
      if (what === "moved") { const other = m.savings([who], freshBank()); main.txns!.push(m.txn(out, -spend, `NEFT TO SELF ${other.bank[0].toUpperCase()}`)); other.txns!.push(m.txn(out, spend, "NEFT FROM SELF")); }
      if (what === "renewal premium") main.txns!.push(m.txn(plus(out, -364), -spend, `ECS ${insurer}`), m.txn(out, -spend, `ECS ${insurer}`));
      if (what === "known payee") main.txns!.push(m.txn("2026-02-10", -round(40_000), "NEFT CITY HOSPITAL"), m.txn(out, -spend, "NEFT CITY HOSPITAL"));
      if (what === "new policy") { main.txns!.push(m.txn(out, -spend, r.pick([`NEFT ${insurer}`, `CHQ PAID ${insurer}`, `ACH D- ${insurer} 77120`]))); m.plant(who, "new insurance policy", `policy:${INSURER_ID[insurer]}`); }
      if (what === "missing") m.plant(who, "missing proceeds", `maturity:${d.id}`);
      if (what === "stranger") { main.txns!.push(m.txn(out, -spend, `RTGS ${r.pick(STRANGERS)}`)); m.plant(who, "unknown payee", "payee:"); }
      if (!["new policy", "missing", "stranger"].includes(what)) m.ordinary.push(`deposit money: ${what}`);
    }

    if (level === "hard") addHardCase(m, r, who, adults, main, freshBank, deposits);
    if (level === "unseen") addUnseenCase(m, r, who, main, freshBank, deposits);
  }
  if (m.people.some((p) => p.id === "kid") && r.chance(0.5)) { m.ordinary.push("child's deposit"); const b = r.pick(BANKS); deposits.push({ a: m.deposit(["kid"], b), bank: b }); }
  m.reportDeposits(deposits);
  return m.build();
}

/** Ordinary events that are awkward for any checker. None of them is a real problem. */
function addHardCase(m: Maker, r: Random, who: string, adults: string[], main: LinkedAccount & { bank: (typeof BANKS)[number] }, freshBank: () => (typeof BANKS)[number], deposits: { a: LinkedAccount; bank: (typeof BANKS)[number] }[]) {
  const kind = r.pick(["none", "spouse repays", "merged bank", "split proceeds", "post office certificate", "no rate"] as const);
  if (kind === "none") return;
  m.ordinary.push(`hard: ${kind}`);
  if (kind === "spouse repays") {
    const [lender, texts] = r.pick(LENDERS);
    const l = m.loan(who, { lender, type: "vehicle" });
    const theirs = m.accounts.find((a) => a.kind === "savings" && a.holderIds.length === 1 && a.holderIds[0] !== who) ?? m.savings([r.pick(adults.filter((a) => a !== who))], freshBank());
    m.repay(l, theirs, texts[0]);
  }
  if (kind === "merged bank") {
    // The account moved to the new bank with a new number. The tax statement still shows the old one.
    m.report(who, { category: "savings_interest", reporter: "THE LAXMI VILAS BANK LTD", accountNumber: r.digits(12), amount: round(r.between(500, 5_000)) });
    m.accounts.push({ id: m.id("sb"), kind: "savings", institution: "DBS Bank", number: `XXXX${r.digits(4)}`, holderIds: [who], balance: round(50_000), coverage: { from: "2025-04-01", to: TODAY }, txns: [] });
  }
  if (kind === "split proceeds") {
    const end = "2026-08-14";
    const d = m.deposit([who], main.bank, { openedOn: plus(end, -365), maturesOn: end, closedOn: end, principal: round(400_000) });
    deposits.push({ a: d, bank: main.bank });
    main.txns!.push(m.txn(end, d.principal!, "FD PRINCIPAL"), m.txn(end, earned(d.principal!, d.ratePct!, d.openedOn!, end), "FD INTEREST"));
  }
  if (kind === "post office certificate") {
    const d: LinkedAccount = { id: m.id("po"), kind: "deposit", institution: "India Post", number: `XXXX${r.digits(4)}`, holderIds: [who], balance: 0, principal: round(300_000), ratePct: 7.7, openedOn: "2020-07-01", maturesOn: "2025-07-01", closedOn: "2025-07-01" };
    m.accounts.push(d);
    payOut(m, main, d);
    m.report(who, { category: "deposit_interest", reporter: "DEPARTMENT OF POSTS", amount: earned(d.principal!, 7.7, d.openedOn!, "2025-07-01") });
  }
  if (kind === "no rate") {
    const b = freshBank();
    deposits.push({ a: { ...m.deposit([who], b, { openedOn: "2024-09-01" }) }, bank: b });
    delete m.accounts.at(-1)!.ratePct;
  }
}

function addUnseenCase(m: Maker, r: Random, who: string, main: LinkedAccount & { bank: (typeof BANKS)[number] }, freshBank: () => (typeof BANKS)[number], deposits: { a: LinkedAccount; bank: (typeof BANKS)[number] }[]) {
  const kind = r.pick(["none", "none", "policy through a gateway", "closed early", "emi changes", "number changed", "loan near a bonus", "short deposit"] as const);
  if (kind === "none") return;
  if (kind === "policy through a gateway" || kind === "closed early") {
    const end = "2026-07-20";
    const d = m.deposit([who], main.bank, { openedOn: plus(end, -300), closedOn: end, maturesOn: plus(end, 430), principal: round(r.between(200_000, 700_000), 10_000) });
    deposits.push({ a: d, bank: main.bank });
    // Closing early costs one percent.
    const got = d.principal! + earned(d.principal!, kind === "closed early" ? d.ratePct! - 1 : d.ratePct!, d.openedOn!, end);
    main.txns!.push(m.txn(plus(end, 1), got, "TD PREMATURE CLOSURE"));
    if (kind === "closed early") { m.ordinary.push("unseen: closed early"); return; }
    main.txns!.push(m.txn(plus(end, 6), -d.principal!, "BILLDESK PGI 88210"));
    m.plant(who, "new insurance policy", "money:");
  }
  if (kind === "emi changes") {
    const l = m.loan(who, { lender: "PIRAMAL CAPITAL LTD", type: "home", openedOn: "2024-03-01" });
    for (let d = "2025-04-05", i = 0; d < TODAY; d = plus(d, 30.4), i++) main.txns!.push(m.txn(d, -Math.round(l.emi! * (1 + i * 0.004)), "NACH DR DIGIO"));
    m.ordinary.push("unseen: emi changes");
  }
  if (kind === "number changed") {
    m.report(who, { category: "savings_interest", reporter: r.pick(main.bank[1]), accountNumber: r.digits(12), amount: round(r.between(500, 4_000)) });
    m.ordinary.push("unseen: number changed");
  }
  if (kind === "loan near a bonus") {
    const l = m.loan(who, { lender: r.pick(STRANGE_LENDERS), type: "personal", openedOn: "2026-04-10", sanctioned: round(250_000) });
    main.txns!.push(m.txn("2026-04-14", round(240_000), "SALARY BONUS"));
    m.plant(who, "unknown loan", `loan:${l.id}`);
  }
  if (kind === "short deposit") {
    const b = freshBank();
    deposits.push({ a: m.deposit([who], b, { openedOn: "2026-02-10", principal: round(300_000) }, false), bank: b });
    m.plant(who, "deposit at a new bank", `deposit:${b[2]}`);
  }
}
