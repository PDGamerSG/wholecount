import { accountsOf } from "../family";
import { displayName, institutionKey, lastFour, sameAccountNumber, sameAfterMerger, sameInstitution, visibleDigits } from "../institutions";
import { interestInYear, interestSinceOpening } from "../interest";
import { roughRupees, rupees } from "../money";
import { byAccount, reportedOnce, withoutCopies } from "../rows";
import type { Family, Finding, LinkedAccount, Paise, TaxRow, Tested, Verdict } from "../types";

/** Typical yearly rates, used only to turn unexplained interest into a rough size. */
const DEPOSIT_RATES = { low: 6.5, high: 7.5 };
const SAVINGS_RATES = { low: 2.5, high: 4 };

const sum = (rows: TaxRow[]) => rows.reduce((s, r) => s + r.amount, 0);

const closeEnough = (gap: Paise, reported: Paise) => Math.abs(gap) <= Math.max(500_00, reported * 0.05);

const sizeFrom = (interest: Paise, rates: { low: number; high: number }) => ({
  low: Math.round((interest * 100) / rates.high),
  high: Math.round((interest * 100) / rates.low),
});

export function groupBy<T>(items: T[], key: (t: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const i of items) groups.set(key(i), [...(groups.get(key(i)) ?? []), i]);
  return groups;
}

type Draft = Omit<Finding, "personId" | "kind">;

function deposits(rows: TaxRow[], mine: LinkedAccount[], personId: string, startYear: number): Draft[] {
  return [...groupBy(rows, (r) => institutionKey(r.reporter))].map(([key, group]) => {
    const name = displayName(group[0].reporter);
    const reported = reportedOnce(group);
    const linked = mine.filter((a) => a.kind === "deposit" && (sameInstitution(a.institution, group[0].reporter) || sameAfterMerger(a.institution, group[0].reporter)));
    const expected = linked.reduce((s, a) => s + interestInYear(a, startYear), 0);
    const gap = reported - expected;
    const unknownTerms = linked.some((a) => !a.principal || !a.ratePct || !a.openedOn);
    const allAtOnce = linked.length > 0 && closeEnough(reported - linked.reduce((s, a) => s + interestSinceOpening(a, startYear), 0), reported);

    const tested: Tested[] = [
      { reason: "Listed twice, as interest and as tax deducted", fits: group.some((r) => r.source === "tds") && group.some((r) => r.source === "report") },
      { reason: "A joint or child's deposit already linked", fits: linked.some((a) => a.holderIds.length > 1 || a.holderIds[0] !== personId) },
      { reason: "A linked deposit that closed during the year", fits: linked.some((a) => !!a.closedOn) },
      { reason: "Several years of interest reported in one year", fits: allAtOnce && !closeEnough(gap, reported) },
    ];
    // A joint or a child's deposit may be reported under someone else, so only this person's own deposits must appear here.
    const own = linked.filter((a) => a.holderIds.length === 1 && a.holderIds[0] === personId).reduce((s, a) => s + interestInYear(a, startYear), 0);
    const short = own - reported > Math.max(500_00, own * 0.25);
    const matches = linked.length > 0 && !short && (gap <= 0 || closeEnough(gap, reported));
    // If it matches only by counting a record that may be a copy, it does not match yet.
    const sureOf = linked.filter((a) => !a.maybeCopy).reduce((s, a) => s + interestInYear(a, startYear), 0);
    const leansOnCopy = matches && !closeEnough(reported - sureOf, reported) && reported > sureOf;
    const verdict: Verdict = leansOnCopy ? "cannot_tell" : matches ? "explained" : short || allAtOnce || unknownTerms ? "cannot_tell" : "look";
    const amount = verdict === "explained" ? reported : leansOnCopy ? reported - sureOf : Math.abs(gap);
    return {
      id: `deposit:${key}`,
      verdict,
      institution: name,
      amount,
      title:
        verdict === "explained" ? `${name} deposits match`
        : leansOnCopy ? `${name} may hold a deposit you have not linked`
        : short ? `${name} reported less interest than expected`
        : linked.length ? `${name} may hold a deposit you have not linked`
        : `A deposit at ${name} is not linked`,
      why:
        verdict === "explained" ? "The interest it reported fits the deposits you linked."
        : leansOnCopy ? "The interest matches only if two of your records are two different deposits. Settle that question first."
        : short ? `Your linked deposits should have earned about ${rupees(expected)}. A deposit may have ended early, or the statement is not complete yet.`
        : allAtOnce ? "This looks like several years of interest reported in one year, so it may not be a missing deposit."
        : unknownTerms ? "A linked deposit has no rate or start date, so we cannot work out what it should have earned."
        : linked.length ? `Your linked deposits explain ${rupees(expected)}. Nothing explains the other ${rupees(gap)}.`
        : `It reported ${rupees(reported)} interest, and no deposit there is linked.`,
      evidence: [
        { record: "tax", says: `${name} reported this interest`, amount: reported },
        { record: "accounts", says: linked.length ? "Your linked deposits should have earned" : "No linked deposit at this bank", amount: linked.length ? expected : undefined },
      ],
      tested,
      estimate: verdict === "look"
        ? { ...sizeFrom(gap, DEPOSIT_RATES), assumes: `held all year at ${DEPOSIT_RATES.low}% to ${DEPOSIT_RATES.high}%` }
        : undefined,
    };
  });
}

function savings(rows: TaxRow[], mine: LinkedAccount[]): Draft[] {
  const groups = byAccount(rows);
  return groups.map((group, i) => {
    const plain = (g: TaxRow[]) => `${institutionKey(g[0].reporter)}:${lastFour(g[0].accountNumber)}`;
    // Two accounts at one bank can share their last four digits. Then the name needs more of the number.
    const key = groups.some((g, j) => j !== i && plain(g) === plain(group)) ? `${plain(group)}:${group[0].accountNumber}` : plain(group);
    const { reporter, accountNumber } = group[0];
    const name = displayName(reporter);
    const reported = reportedOnce(group);
    const atBank = mine.filter((a) => a.kind === "savings" && sameInstitution(a.institution, reporter));
    const answers = atBank.map((a) => sameAccountNumber(a.number, accountNumber));
    const merged = mine.filter((a) => a.kind === "savings" && sameAfterMerger(a.institution, reporter));
    const moved = merged.length > 0;
    const sameNumber = merged.some((a) => sameAccountNumber(a.number, accountNumber) === "yes");
    // Four shown digits can fit two linked accounts. Then the statement does not say which one it means.
    const fitsTwo = answers.filter((a) => a === "yes").length > 1 && visibleDigits(accountNumber) < 8;
    const verdict: Verdict = fitsTwo ? "cannot_tell" : answers.includes("yes") || sameNumber ? "explained" : answers.includes("unknown") || moved ? "cannot_tell" : "look";
    const ends = lastFour(accountNumber);
    const which = ends ? `account ending ${ends}` : "account";
    return {
      id: `savings:${key}`,
      verdict,
      institution: name,
      amount: reported,
      title: verdict === "explained" ? `${name} ${which} matches` : `${name} ${which} is not linked`,
      why:
        verdict === "explained" ? "The account in the tax statement is one you linked."
        : fitsTwo ? "You linked two accounts here with these last four digits, and the statement does not say which one this is."
        : moved ? `${name} and ${displayName(merged[0].institution)} merged, and you have a linked account there. This may be the same one under another number.`
        : verdict === "cannot_tell" ? "The statement gives no usable account number, so it may be the one you already linked."
        : atBank.length ? "You linked a different account at this bank."
        : "No account at this bank is linked.",
      evidence: [
        { record: "tax", says: `${name} reported interest on this ${which}`, amount: reported },
        { record: "accounts", says: verdict === "explained" ? "Linked" : atBank.length ? `Linked here: ${atBank.map((a) => lastFour(a.number) || "no number").join(", ")}` : "Nothing linked at this bank" },
      ],
      tested: [
        { reason: "The same account under a masked number", fits: fitsTwo ? "unknown" : answers.includes("yes") ? true : answers.includes("unknown") ? "unknown" : false },
        { reason: "A bank that merged into one you linked", fits: sameNumber ? true : moved ? "unknown" : false },
      ],
      estimate: verdict === "look"
        ? { ...sizeFrom(reported, SAVINGS_RATES), assumes: `average balance at ${SAVINGS_RATES.low}% to ${SAVINGS_RATES.high}%` }
        : undefined,
    };
  });
}

function dividends(rows: TaxRow[], mine: LinkedAccount[]): Draft[] {
  const places = mine.filter((a) => a.kind === "demat" || a.kind === "fund");
  const known = places.flatMap((a) => a.holdings ?? []);
  const groups = [...groupBy(rows, (r) => institutionKey(r.reporter)).values()];
  const matched = groups.filter((g) => known.some((h) => sameInstitution(h, g[0].reporter)));
  const unmatched = groups.filter((g) => !matched.includes(g));
  const names = (gs: TaxRow[][]) => gs.map((g) => displayName(g[0].reporter)).join(", ");
  const total = (gs: TaxRow[][]) => gs.reduce((s, g) => s + reportedOnce(g), 0);
  const drafts: Draft[] = [];
  if (matched.length)
    drafts.push({
      id: "dividend:matched", verdict: "explained", institution: "Shares and funds", amount: total(matched),
      title: "Dividends match your linked holdings", why: `Paid by ${names(matched)}.`,
      evidence: [{ record: "tax", says: "Dividends reported", amount: total(matched) }, { record: "accounts", says: "These holdings are linked" }],
      tested: [],
    });
  if (unmatched.length) {
    const noDetail = places.some((a) => !a.holdings);
    drafts.push({
      id: "dividend:unmatched", verdict: noDetail ? "cannot_tell" : "look", institution: "Shares and funds", amount: total(unmatched),
      title: "Dividends from shares you have not linked",
      why: noDetail ? "A linked account does not list its holdings, so these may already be in it." : `${names(unmatched)} paid dividends, but no linked account holds them.`,
      evidence: [{ record: "tax", says: `Dividends from ${names(unmatched)}`, amount: total(unmatched) }, { record: "accounts", says: places.length ? "Not in any linked demat or fund account" : "No demat or fund account is linked" }],
      tested: [{ reason: "Held in a linked account that hides its holdings", fits: noDetail ? "unknown" : false }],
    });
  }
  return drafts;
}

/** CDSL and NSDL number their accounts separately. */
const otherDepository = (a: string, b: string) => /cdsl|nsdl/i.test(a) && /cdsl|nsdl/i.test(b) && /cdsl/i.test(a) !== /cdsl/i.test(b);

function trades(rows: TaxRow[], mine: LinkedAccount[]): Draft[] {
  const demats = mine.filter((a) => a.kind === "demat");
  const groups = byAccount(rows);
  return groups.map((group, i) => {
    const shared = groups.some((g, j) => j !== i && lastFour(g[0].accountNumber) === lastFour(group[0].accountNumber));
    const ends = lastFour(group[0].accountNumber);
    const answers = demats.map((a) => (otherDepository(a.institution, group[0].reporter) ? "no" : sameAccountNumber(a.number, group[0].accountNumber)));
    const verdict: Verdict = answers.includes("yes") ? "explained" : answers.includes("unknown") ? "cannot_tell" : "look";
    return {
      id: shared ? `demat:${ends}:${institutionKey(group[0].reporter)}:${group[0].accountNumber ?? ""}` : `demat:${ends}`, verdict, institution: "Demat account", amount: sum(group),
      title: verdict === "explained" ? "Demat account matches" : `A demat account${ends ? ` ending ${ends}` : ""} is not linked`,
      why: verdict === "explained" ? "The trades belong to a demat account you linked." : "Shares or funds were traded under a client number that is not linked.",
      evidence: [{ record: "tax", says: `Trades under client number ending ${ends || "unknown"}`, amount: sum(group) }, { record: "accounts", says: demats.length ? `Linked: ${demats.map((a) => lastFour(a.number)).join(", ")}` : "No demat account is linked" }],
      tested: [{ reason: "The same account under a masked number", fits: answers.includes("yes") ? true : answers.includes("unknown") ? "unknown" : false }],
    };
  });
}

/** Compares one person's tax statement with the accounts linked for them. */
export function findForgottenAccounts(family: Family, personId: string): Finding[] {
  const statement = family.outside[personId]?.tax;
  if (!statement) return [];
  const mine = accountsOf(family, personId);
  const of = (c: TaxRow["category"]) => withoutCopies(statement.rows).filter((r) => r.category === c && r.amount > 0);
  const drafts = [
    ...deposits(of("deposit_interest"), mine, personId, statement.startYear),
    ...savings(of("savings_interest"), mine),
    ...trades(of("securities_trade"), mine),
    ...dividends(of("dividend"), mine),
  ];
  return drafts.map((d) => ({ ...d, id: `${personId}:account:${statement.startYear}:${d.id}`, personId, kind: "account" as const }));
}

export const sizeText = (e: NonNullable<Finding["estimate"]>) => `About ${roughRupees(e.low)} to ${roughRupees(e.high)}, if ${e.assumes}`;
