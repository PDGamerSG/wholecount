import { XMLParser, XMLValidator } from "fast-xml-parser";
import { z } from "zod";
import type { Day, LinkedAccount, Paise, Txn } from "@/engine/types";

/**
 * Reads one account as the Account Aggregator network sends it, in ReBIT's published deposit and term deposit
 * schemas. Written from the public documentation. It has not been tried on a real person's data.
 */
const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "", removeNSPrefix: true, parseAttributeValue: false, isArray: (name) => name === "Transaction" });

const amount = z.string().regex(/^-?\d+(\.\d+)?$/, "This amount is not a number.");
const day = z.iso.date();
const time = z.string().refine((t) => !Number.isNaN(Date.parse(t)), "This is not a date.");
const attrs = z.object({ maskedAccNumber: z.string(), linkedAccRef: z.string().min(1) });
const profile = z.object({ Holders: z.object({ type: z.enum(["SINGLE", "JOINT"]) }) });

const savings = attrs.extend({
  type: z.literal("deposit"),
  Profile: profile,
  Summary: z.object({ currentBalance: amount, balanceDateTime: time }),
  Transactions: z.object({
    startDate: day, endDate: day,
    Transaction: z.array(z.object({ type: z.enum(["CREDIT", "DEBIT"]), amount, transactionTimestamp: time, narration: z.string() })).default([]),
  }),
});
const term = attrs.extend({
  type: z.literal("term_deposit"),
  Profile: profile,
  Summary: z.object({ principalAmount: amount, interestRate: amount, openingDate: day, maturityDate: day, currentValue: amount }),
  Transactions: z.object({ endDate: day }).optional(),
});
const known = z.discriminatedUnion("type", [savings, term], { error: "This kind of account is not supported yet." });

/** Rupee text to whole paise, without passing through a rounding decimal. */
function paise(text: string): Paise {
  const [, sign, whole, part = ""] = text.match(/^(-?)(\d+)(?:\.(\d+))?$/)!;
  const digits = part.padEnd(3, "0");
  const value = Number(whole) * 100 + Number(digits.slice(0, 2)) + (digits[2] >= "5" ? 1 : 0);
  return sign && value ? -value : value;
}

/** The calendar day in India. A late-night payment sent in UTC belongs to the next day here. */
const indianDay = (t: string): Day => new Date(Date.parse(t) + 330 * 60_000).toISOString().slice(0, 10);

export interface ReadAccount {
  account: LinkedAccount;
  /** The record says it is joint but never names the other holder, so the family has to. */
  joint: boolean;
}

export function readAggregatorAccount(xml: string, from: { institution: string; holderIds: string[] }): ReadAccount {
  // A document type can declare its own entities, which is a known way to attack XML readers.
  if (/<!DOCTYPE/i.test(xml) || XMLValidator.validate(xml) !== true) throw new Error("This is not a readable account record.");
  const parsed = known.safeParse((parser.parse(xml) as { Account?: unknown }).Account);
  if (!parsed.success) throw new Error(parsed.error.issues[0].message);
  const a = parsed.data;
  const base = { id: a.linkedAccRef, institution: from.institution, number: a.maskedAccNumber, holderIds: from.holderIds };
  const joint = a.Profile.Holders.type === "JOINT";

  if (a.type === "term_deposit")
    return { joint, account: { ...base, kind: "deposit", balance: paise(a.Summary.currentValue), principal: paise(a.Summary.principalAmount), ratePct: Number(a.Summary.interestRate), openedOn: a.Summary.openingDate, maturesOn: a.Summary.maturityDate, asOf: a.Transactions?.endDate } };

  const { startDate, endDate, Transaction } = a.Transactions;
  // Bank entry ids can be empty, repeated or changed, so they are never used to match entries.
  const txns = Transaction.map((t, i): Txn => ({ id: `${a.linkedAccRef}:${i}`, date: indianDay(t.transactionTimestamp), amount: (t.type === "DEBIT" ? -1 : 1) * Math.abs(paise(t.amount)), narration: t.narration }));
  return { joint, account: { ...base, kind: "savings", balance: paise(a.Summary.currentBalance), asOf: a.Summary.balanceDateTime, coverage: { from: startDate, to: endDate }, txns } };
}
