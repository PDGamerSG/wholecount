import type { Family, LinkedAccount, Loan, Person, TaxRow, Txn } from "../engine/types";

export interface Expected {
  personId: string;
  kind: "account" | "loan" | "money_move" | "double" | "income";
  institution: string;
  ends?: string;
  amount?: number;
  what: string;
}

export interface OutsideCase {
  family: Family;
  problems: Expected[];
  ordinary: string[];
  trueTotal: number;
}

const from = "2025-04-01";
const to = "2026-12-20";
const rupees = (n: number) => Math.round(n * 100);
const suffix = (account: LinkedAccount) => account.number!.slice(-4);
const pad = (n: number) => String(n).padStart(2, "0");

// Month zero is April 2025. All dates are civil dates, independent of local time.
function date(month: number, day = 1) {
  return new Date(Date.UTC(2025, 3 + month, day)).toISOString().slice(0, 10);
}

function days(start: string, end: string) {
  return (Date.parse(end) - Date.parse(start)) / 86_400_000;
}

const names = {
  "State Bank of India": "STATE BANK OF INDIA (SBIN)",
  "HDFC Bank": "HDFC BANK LIMITED [HDFC]",
  "Bank of Baroda": "BANK OF BARODA - BOB",
  "ICICI Bank": "ICICI BANK LTD.",
  "Axis Bank": "AXIS BANK LIMITED (UTIB)",
  "Union Bank of India": "UNION BANK OF INDIA (UBIN)",
  "Canara Bank": "CANARA BANK (CNRB)",
};
type Bank = keyof typeof names;
type Savings = LinkedAccount & { institution: Bank; txns: Txn[] };
type Customer = { personId: string; main: Savings; spare: Savings };
interface DepositOptions {
  holders?: string[];
  rate?: number;
  early?: number;
  rollover?: boolean;
}

// Cumulative deposit value after complete quarters and any broken final quarter.
function value(principal: number, rate: number, start: number, asOf: string) {
  let amount = principal;
  let month = start;
  while (date(month + 3) <= asOf) {
    amount += Math.round(amount * rate / 400);
    month += 3;
  }
  return amount + Math.round(amount * rate * days(date(month), asOf) / 36500);
}

export function makeOutsideFamily(seed: number): OutsideCase {
  let state = seed >>> 0;
  function int(low: number, high: number) {
    state = (state + 0x6d2b79f5) >>> 0;
    let z = Math.imul(state ^ (state >>> 15), state | 1);
    z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
    return low + Math.floor((((z ^ (z >>> 14)) >>> 0) / 2 ** 32) * (high - low + 1));
  }
  function shuffled<T>(items: T[]) {
    for (let i = items.length - 1; i > 0; i--) {
      const j = int(0, i);
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }
  const pick = <T>(items: T[]) => items[int(0, items.length - 1)];
  let serial = 0;
  const id = () => `f${seed}-${++serial}`;
  const numbers = new Set<string>();
  function digits() {
    let n: string;
    do {
      n = String(int(0, 9999)).padStart(4, "0");
    } while (numbers.has(n));
    numbers.add(n);
    return n;
  }

  const people: Person[] = [];
  const accounts: LinkedAccount[] = [];
  const outside: Family["outside"] = {};
  const ordinary: string[] = [];
  const problems: Expected[] = [];
  const opening = new Map<Savings, number>();
  function tax(personId: string, row: Omit<TaxRow, "id">) {
    outside[personId].tax!.rows.push({ ...row, id: id() });
  }
  function post(a: Savings, date: string, amount: number, narration: string) {
    a.txns.push({ id: id(), date, amount, narration });
    a.balance += amount;
  }
  function savings(personId: string, institution: Bank): Savings {
    const a: Savings = {
      id: id(), kind: "savings", institution, number: "XXXXXX" + digits(),
      holderIds: [personId], coverage: { from, to }, txns: [], balance: rupees(int(85000, 185000)),
    };
    accounts.push(a);
    opening.set(a, a.balance);
    return a;
  }

  const banks = shuffled(Object.keys(names) as Bank[]);
  const surname = pick(["Rao", "Sethi", "Pillai", "Shah", "Bose", "Desai", "Menon"]);
  const relatives = [
    ["self", "Nisha", "Meera", "Divya"], ["spouse", "Rohan", "Vijay", "Amit"],
    ["mother", "Veena", "Lata", "Radha"], ["father", "Manoj", "Ashok", "Sudhir"],
    ["sister", "Kavita", "Priya", "Sneha"],
  ];
  const adults: Customer[] = relatives.slice(0, int(2, 5)).map(([relation, ...first]) => {
    const personId = id();
    people.push({ id: personId, relation, name: pick(first) + " " + surname });
    outside[personId] = { tax: { startYear: 2025, rows: [] }, credit: { asOf: to, loans: [] } };
    const main = savings(personId, banks.pop()!);
    return { personId, main, spare: savings(personId, pick(banks)) };
  });
  const [worker, partner] = adults;
  const elder = adults[2] ?? partner;
  const [mover, other, shopper = other] = shuffled([...adults]);
  const duplicateJoint = int(0, 1) === 1;
  const duplicate = pick(adults).spare;
  if (duplicateJoint) {
    duplicate.holderIds.push(pick(adults.filter(a => a.spare !== duplicate)).personId);
  }

  // Set aside cash already on hand on 1 April for each planned FD subscription.
  // Rollovers use the preceding maturity credit instead.
  const quarters = new Map<Savings, number[]>();
  function deposit(a: Savings, principal: number, start: number, term: number, options: DepositOptions = {}) {
    const { holders = [a.holderIds[0]], early, rollover } = options;
    const rate = options.rate ?? pick([6.5, 6.75, 7, 7.1, 7.25]);
    const end = early ?? start + term;
    const closed = date(end) <= to;
    const number = "XXXX" + digits();
    if (!rollover) {
      opening.set(a, opening.get(a)! + principal);
      a.balance += principal;
    }
    post(a, date(start), -principal, pick([
      `TRF TO MOD A/C ${number} / BR 0142`, `INB-FD BOOKING-${number}`,
      `MB:TDR OPEN/${number}/SELF`,
    ]));
    const proceeds = value(principal, early ? rate - 1 : rate, start, closed ? date(end) : to);
    accounts.push({
      id: id(), kind: "deposit", institution: a.institution, number, holderIds: holders,
      principal, ratePct: rate, openedOn: date(start), maturesOn: date(start + term),
      ...(closed && { closedOn: date(end) }), balance: closed ? 0 : proceeds,
    });
    // All closures are after March. A minor's funding account belongs to the guardian.
    if (start < 12) {
      const q = quarters.get(a) ?? [0, 0, 0, 0];
      let previous = principal;
      for (let m = start; m < 12; m += 3) {
        const current = value(principal, rate, start, date(m + 3));
        q[m / 3] += current - previous;
        previous = current;
      }
      quarters.set(a, q);
    }
    return { proceeds, number, rate };
  }

  const twins = pick(adults);
  const joint = pick(adults.filter(a => a !== twins));
  const large = int(0, 1) === 1;
  for (const a of adults) {
    const amount = rupees(a === worker && large ? int(16, 20) * 100000 : int(10, 34) * 10000);
    const holders = [a.personId];
    if (a === joint) holders.push(pick(adults.filter(b => b !== a)).personId);
    const { rate } = deposit(a.main, amount, 0, 36, { holders });
    if (a === twins) deposit(a.main, amount, 0, 36, { rate });
  }
  ordinary.push("equal deposits opened together", "joint deposit taxed to first holder");
  if (int(0, 2) === 0) {
    const guardian = pick([worker, partner]);
    const child = id();
    people.push({ id: child, name: pick(["Ria", "Kiran", "Aarav"]) + " " + surname,
      relation: "child", guardianId: guardian.personId });
    deposit(guardian.main, rupees(int(5, 15) * 10000), 6, 36, { holders: [child] });
    ordinary.push("child interest under guardian");
  }

  const early = int(0, 1) === 1;
  const a = other.spare;
  const old = deposit(a, rupees(int(12, 28) * 10000), 6, early ? 24 : 12, early ? { early: 15 } : {});
  post(a, date(early ? 15 : 18), old.proceeds,
    early ? `PREMATURE ENCASHMENT TD ${old.number} PENAL INT 1%` : `FD MATURITY CR ${old.number}`);
  if (!early) deposit(a, old.proceeds, 18, 24, { rollover: true });
  ordinary.push(early ? "early closure with penalty" : "renewal with interest");

  const dest = mover.spare;
  const start = pick([0, 3]);
  const { proceeds, number } = deposit(dest, rupees(int(18, 53) * 10000), start, 12);
  if (int(0, 1)) {
    post(dest, date(start + 12), proceeds, pick([
      `BY TRANSFER-TDR MAT PROCEEDS ${number}`, `FD CLOSR/${number}/MATURITY`,
    ]));
    const [institution, payee] = pick([
      ["SBI Life Insurance", "SBILIFE INS CO"], ["HDFC Life Insurance", "HDFC LIFE INS"],
      ["LIC of India", "LIC OF INDIA"],
    ]);
    const ref = int(102300, 999999);
    const policy = digits();
    post(dest, date(start + 12, int(2, 5)), -proceeds, ref % 2
      ? `NEFT/UTR${ref}/${payee}/NEW POLICY FIRST PREMIUM/${policy}`
      : `INB/${payee}/NEW BUSINESS SINGLE PREM/PROPOSAL ${ref}${policy}`);
    problems.push({ personId: mover.personId, kind: "money_move", institution,
      ends: number.slice(-4), amount: proceeds, what: "maturity paid into new life policy" });
  } else {
    problems.push({ personId: mover.personId, kind: "money_move", institution: dest.institution,
      ends: number.slice(-4), amount: proceeds, what: "maturity proceeds missing" });
  }

  // The annual bank figure is the only record of the extra term deposit.
  const missing = pick(adults);
  const sameBank = int(0, 1) === 1;
  const institution = sameBank ? missing.main.institution : pick(["Indian Bank", "Federal Bank", "Bank of India"]);
  const extra = rupees(int(20, 38) * 10000);
  const interest = value(extra, pick([6.5, 7, 7.25]), 0, date(12)) - extra;
  problems.push({ personId: missing.personId, kind: "account", institution, amount: interest,
    what: sameBank ? "deposit at a linked bank" : "deposit at an unlinked bank" });
  if (!sameBank) {
    tax(missing.personId, { category: "deposit_interest", source: "report",
      reporter: institution.toUpperCase() + " (SFT-016)", amount: interest });
  }
  let hasTds = false;
  for (const [account, q] of quarters) {
    const personId = account.holderIds[0];
    const reporter = names[account.institution];
    const total = q.reduce((s, v) => s + v, 0);
    const hidden = sameBank && account === missing.main;
    const amount = hidden ? total + interest : Math.round(total * int(992, 1008) / 1000);
    tax(personId, { category: "deposit_interest", reporter, source: "report", amount });
    if (total > rupees(100000)) {
      hasTds = true;
      let allocated = 0;
      q.forEach((v, i) => {
        const gross = i === 3 ? amount - allocated : Math.round(amount * v / total);
        allocated += gross;
        tax(personId, { category: "deposit_interest", source: "tds",
          reporter: account.institution.toUpperCase() + " - TDS CELL", amount: gross });
        post(account, date(3 * (i + 1), 0), -Math.round(gross / 10), "TDS RECOVERY ON TERM DEPOSITS");
      });
    }
  }
  if (hasTds) ordinary.push("quarterly TDS repeats annual interest");

  const gaps = shuffled(["savings", "demat", "loan"]).slice(0, int(1, 2));
  for (const gap of gaps) {
    // Keep an unlinked savings account from explaining away a missing EMI.
    const { personId, main } = gap === "savings" ? other : gap === "loan" ? mover : pick(adults);
    const ends = digits();
    if (gap === "savings") {
      const amount = rupees(int(1140, 10450));
      tax(personId, { category: "savings_interest", source: "report", amount,
        accountNumber: "00120400" + ends, reporter: names[main.institution] });
      problems.push({ personId, kind: "account", institution: main.institution, ends,
        amount, what: "forgotten savings account" });
    } else if (gap === "demat") {
      tax(personId, { category: "securities_trade", source: "report", amount: rupees(int(35, 240) * 1000),
        accountNumber: "120816000124" + ends, reporter: "CENTRAL DEPOSITORY SERVICES (INDIA) LTD (CDSL)" });
      post(main, date(8, 14), -rupees(354), `DP AMC/BO ID XX${ends}/CDSL DEMAT + GST`);
      problems.push({ personId, kind: "account", institution: "CDSL", ends, what: "forgotten demat" });
    } else {
      // Seasoned debt, several instalments due, with no trace even of disbursement.
      const sanctioned = rupees(int(4, 9) * 100000);
      const lender = pick(["Bajaj Finance", "Tata Capital", "Aditya Birla Finance"]);
      const outstanding = Math.round(sanctioned * 0.82);
      outside[personId].credit!.loans.push({ id: id(), lender: lender.toUpperCase() + " LTD",
        type: "personal", number: "XXXX" + ends, role: "borrower", openedOn: date(9, 10),
        sanctioned, outstanding, emi: Math.round(sanctioned * 0.031) });
      problems.push({ personId, kind: "loan", institution: lender, ends, amount: outstanding,
        what: "unrecognised personal loan" });
    }
  }

  const pensionStops = int(0, 1) === 1;
  const incomeGap = int(0, 1) === 1;
  const rentStops = incomeGap && !pensionStops;
  const moved = !incomeGap || rentStops;
  const pension = rupees(int(22, 47) * 1000 + int(20, 950));
  const rent = rupees(int(14, 31) * 1000);
  const last = int(14, 16);
  const switchAt = int(8, 13);
  const pensionRef = digits();
  for (let m = 0; m < 20; m++) {
    if (moved || m <= last) {
      const switched = moved && m >= switchAt;
      post(switched ? elder.spare : elder.main, date(m, 28), pension,
        switched ? `NEFT/CPPC/PENSION PPO XX${pensionRef}` : `BY PEN CR/CPPC/PPO-${pensionRef}/${date(m).slice(0, 7)}`);
    }
  }
  if (moved) ordinary.push("pension moved to another bank");
  if (incomeGap) {
    if (rentStops) {
      for (let m = 0; m <= last; m++) {
        post(worker.spare, date(m, int(3, 7)), rent, pick([
          "UPI/K NAIR/FLAT B12 RENT", "IMPS/P2A/K NAIR/HOUSE RENT B12",
        ]));
      }
    }
    const recipient = rentStops ? worker.spare : elder.main;
    problems.push({ personId: recipient.holderIds[0], kind: "income", institution: recipient.institution,
      ends: suffix(recipient), amount: rentStops ? rent : pension,
      what: rentStops ? "rent stopped" : "pension stopped" });
  }

  const agency = int(0, 1) === 1;
  const changing = int(0, 1) === 1;
  const lender = agency ? "MAHINDRA & MAHINDRA FINANCIAL SERVICES LTD" : "KOTAK MAHINDRA BANK LTD";
  const loanNo = digits();
  const emi = rupees(int(11, 18) * 1000 + int(0, 500));
  const salary = rupees(int(85, 135) * 1000);
  const sanctioned = emi * 42;
  const bonus = int(4, 7);
  const reset = int(9, 15);
  const premium = rupees(int(18, 36) * 1000);
  let debt = sanctioned;
  let payment = emi;
  for (let m = 0; m <= 20; m++) {
    post(worker.main, date(m, 2), salary, `NEFT-SALARY/PRISM SYSTEMS PVT LTD/${date(m).slice(0, 7)}`);
    if (m === bonus) post(worker.main, date(m, 3), salary, "PRISM SYSTEMS PVT LTD/ANNUAL BONUS");
    if (changing && m === reset) payment += rupees(int(5, 18) * 100);
    post(worker.main, date(m, 6), -payment, agency
      ? `ACH DR/INDIAIDEAS COLLECTION/MMFSL/VEH EMI ${loanNo}`
      : `NACH-DR-KOTAK MAH BANK-PL EMI-XX${loanNo}`);
    debt += Math.round(debt * 0.009) - payment;
    if (!changing) post(worker.main, date(m, 8), -emi, "UPI/MEHTA/RENT FLAT 3C/landlord@oksbi");
    if (m % 12 === 4) post(worker.main, date(m, 12), -premium, "LIC INDIA/ECS/RENEWAL PREM/POL XX4638");
    if (!agency) post(worker.main, date(m, 15), -rupees(int(900, 7900)), "BBPS/KOTAK CREDIT CARD BILL");
  }
  ordinary.push("salary bonus", "yearly life premium",
    changing ? "EMI rate reset" : "house rent equals EMI",
    agency ? "loan paid through collection agency" : "loan and card from same lender");
  const loans: Loan[] = outside[worker.personId].credit!.loans;
  loans.push({ id: id(), lender, type: agency ? "vehicle" : "personal", number: "XX" + loanNo,
    openedOn: "2025-03-06", role: "borrower", sanctioned, outstanding: debt, emi: payment });
  if (!agency) loans.push({ id: id(), lender, type: "card", number: "XXXX" + digits(),
    openedOn: "2023-11-20", role: "borrower", sanctioned: rupees(125000), outstanding: 0 });

  const sip = rupees(pick([1500, 2000, 2500]));
  const fund = pick(["SBI", "HDFC", "ICICI Prudential"]);
  for (let m = 0; m <= 20; m++) {
    post(partner.main, date(m, 10), -sip, `ACH D/${fund.toUpperCase()} MUTUAL FUND/SIP/BSE STAR MF`);
  }
  accounts.push({ id: id(), kind: "fund", holderIds: [partner.personId], institution: fund + " Mutual Fund",
    holdings: [fund + " Nifty 50 Index Fund - Growth"], balance: sip * 22, number: "XX" + digits() });
  ordinary.push("insurer namesake mutual fund SIP");

  if (int(0, 1)) {
    const investor = pick(adults);
    const dividend = rupees(int(3, 12) * 100);
    accounts.push({ id: id(), kind: "demat", institution: "NSDL", number: "XXXX" + digits(),
      holderIds: [investor.personId], holdings: ["Infosys Limited"], balance: rupees(int(1250, 1750) * 100) });
    tax(investor.personId, { category: "dividend", source: "report", reporter: "INFOSYS LTD.",
      amount: dividend });
    post(investor.main, date(7, 7), dividend, "NECS/INFOSYS LTD/INTERIM DIV");
    ordinary.push("dividend on linked shares");
  }

  const refund = rupees(int(800, 4900));
  post(shopper.spare, date(7, 17), -refund, "UPI/DR/531708234681/IRCTC");
  post(shopper.spare, date(7, 18), refund, "REV-UPI/531708234681/TXN FAILED");
  ordinary.push("failed UPI payment reversed");

  // Credit savings interest on daily closing balances. The first four credits
  // make the numbered AIS row. The next two stay in the bank history only.
  for (const [account, initial] of opening) {
    for (let m = 0; m <= 20; m++) {
      post(account, date(m, int(11, 19)), -rupees(int(90, 850)),
        pick(["UPI/DR/MILK DEPOT", "POS 0812/SMART BAZAAR", "BBPS/BESCOM/NETBANKING"]));
    }
    account.txns.sort((x, y) => x.date.localeCompare(y.date));
    let balance = initial;
    let cursor = 0;
    let fy = 0;
    const credits: Txn[] = [];
    for (let m = 0; m < 18; m += 3) {
      let day = date(m);
      const next = date(m + 3);
      let weighted = 0;
      while (cursor < account.txns.length && account.txns[cursor].date < next) {
        const t = account.txns[cursor++];
        weighted += balance * days(day, t.date);
        day = t.date;
        balance += t.amount;
      }
      weighted += balance * days(day, next);
      const amount = Math.round(weighted / 14600); // 2.5% p.a. on daily closing balances
      if (m < 12) fy += amount;
      credits.push({ id: id(), date: date(m + 3, 0), amount, narration: "INT.PD/SB A/C/" + suffix(account) });
      balance += amount;
      account.balance += amount;
    }
    account.txns.push(...credits);
    account.txns.sort((x, y) => x.date.localeCompare(y.date));
    tax(account.holderIds[0], { category: "savings_interest", source: "report",
      accountNumber: "00780100" + suffix(account), reporter: names[account.institution], amount: fy });
  }
  const legacy = accounts.find(s => s.kind === "savings" && s.institution === "Canara Bank");
  if (legacy) {
    // An old passbook label survives in a saved connection.
    legacy.institution = "Syndicate Bank";
    ordinary.push("merged bank under old name");
  }

  const trueTotal = accounts.reduce((sum, account) => sum + account.balance, 0);
  const cutoff = date(int(15, 19), 20);
  const since = date(int(1, 5));
  const history = duplicate.txns.filter(t => t.date <= cutoff);
  const copy: LinkedAccount = {
    ...duplicate, id: id(), holderIds: [...duplicate.holderIds].reverse(),
    coverage: { from: since, to: cutoff },
    balance: opening.get(duplicate)! + history.reduce((sum, t) => sum + t.amount, 0),
    txns: history.filter(t => t.date >= since).map(t => ({ ...t, id: id() })),
  };
  accounts.push(copy);
  ordinary.push(duplicateJoint ? "joint holders linked same savings" : "file overlaps live savings");

  for (const record of Object.values(outside)) {
    shuffled(record.tax!.rows);
    record.credit!.loans.sort((x, y) => x.openedOn.localeCompare(y.openedOn));
  }
  return { family: { people, accounts: shuffled(accounts), outside }, problems, ordinary, trueTotal };
}
