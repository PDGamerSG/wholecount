/** Money is a whole number of paise. Days are ISO strings, so they compare as text. */
export type Paise = number;
export type Day = string;

export interface Person {
  id: string;
  name: string;
  relation: string;
  /** Set for a child: whose tax statement carries this child's interest. */
  guardianId?: string;
}

export interface Txn {
  id: string;
  date: Day;
  /** Positive is money in, negative is money out. */
  amount: Paise;
  narration: string;
}

export type AccountKind = "savings" | "deposit" | "demat" | "fund";

/** An account the family has linked, as its bank or depository describes it. */
export interface LinkedAccount {
  id: string;
  kind: AccountKind;
  institution: string;
  /** May be masked, e.g. "XXXXXX4821". */
  number?: string;
  holderIds: string[];
  balance: Paise;
  /** When the balance was true: a day, or a day and time. */
  asOf?: string;
  /** Deposits only. */
  principal?: Paise;
  ratePct?: number;
  openedOn?: Day;
  maturesOn?: Day;
  closedOn?: Day;
  /** Savings only. The days `txns` covers, both ends included. */
  coverage?: { from: Day; to: Day };
  txns?: Txn[];
  /** Set while it is not settled whether this record is a second copy of another. */
  maybeCopy?: boolean;
  /** Companies or schemes held, for demat and fund accounts. */
  holdings?: string[];
}

export type TaxCategory = "savings_interest" | "deposit_interest" | "dividend" | "securities_trade";

/** One line of the yearly tax statement (AIS). */
export interface TaxRow {
  id: string;
  category: TaxCategory;
  /** "bank" rows come from the bank's yearly report, "tds" rows from tax deducted. */
  source: "report" | "tds";
  reporter: string;
  accountNumber?: string;
  amount: Paise;
}

export interface TaxStatement {
  /** The April the year starts in: 2025 means 1 Apr 2025 to 31 Mar 2026. */
  startYear: number;
  rows: TaxRow[];
  /** Part of the file could not be read, so silence in it proves nothing. */
  incomplete?: boolean;
}

export type LoanRole = "borrower" | "joint" | "guarantor";

export interface Loan {
  id: string;
  lender: string;
  type: "personal" | "home" | "vehicle" | "consumer" | "card";
  number?: string;
  openedOn: Day;
  closedOn?: Day;
  sanctioned: Paise;
  outstanding: Paise;
  emi?: Paise;
  role: LoanRole;
}

export interface CreditReport {
  asOf: Day;
  loans: Loan[];
}

/** The two outside records for one person. Linked accounts are kept for the family as a whole. */
export interface OutsideRecords {
  tax?: TaxStatement;
  credit?: CreditReport;
}

export interface Family {
  people: Person[];
  accounts: LinkedAccount[];
  outside: Record<string, OutsideRecords>;
}

export type FindingKind = "account" | "loan" | "money_move" | "income" | "double";
export type Verdict = "explained" | "look" | "cannot_tell";
export type RecordName = "accounts" | "tax" | "credit";

export interface Evidence {
  record: RecordName;
  says: string;
  amount?: Paise;
}

/** An innocent explanation that was tested before raising anything. */
export interface Tested {
  reason: string;
  fits: boolean | "unknown";
}

export interface Finding {
  id: string;
  personId: string;
  kind: FindingKind;
  verdict: Verdict;
  title: string;
  why: string;
  institution: string;
  amount: Paise;
  /** The two records that should agree. */
  evidence: [Evidence, Evidence];
  tested: Tested[];
  /** A deposit size that would explain the amount. Never added to net worth. */
  estimate?: { low: Paise; high: Paise; assumes: string };
  actBy?: Day;
  /** Two holders of one account gave different answers. It stays open for both. */
  disputed?: boolean;
}
