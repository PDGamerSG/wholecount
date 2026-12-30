import { z } from "zod";

/** Shape of the data the check accepts from outside. Anything unexpected is refused, not guessed at. */
const day = z.iso.date();
const paise = z.int();
const id = z.string().min(1).max(120);
const text = z.string().max(300);

const person = z.object({ id, name: text, relation: text, guardianId: id.optional() });
const txn = z.object({ id, date: day, amount: paise, narration: text });
const account = z.object({
  id, kind: z.enum(["savings", "deposit", "demat", "fund"]), institution: text, number: text.optional(), holderIds: z.array(id).min(1).max(6), balance: paise, asOf: z.union([day, z.iso.datetime({ offset: true })]).optional(),
  principal: paise.positive().optional(), ratePct: z.number().min(0).max(25).optional(), openedOn: day.optional(), maturesOn: day.optional(), closedOn: day.optional(),
  coverage: z.object({ from: day, to: day }).optional(), txns: z.array(txn).max(20_000).optional(), holdings: z.array(text).max(2_000).optional(),
});
const tax = z.object({
  startYear: z.int().min(2020).max(2100),
  rows: z.array(z.object({ id, category: z.enum(["savings_interest", "deposit_interest", "dividend", "securities_trade"]), source: z.enum(["report", "tds"]), reporter: text, accountNumber: text.optional(), amount: paise })).max(5_000),
  incomplete: z.boolean().optional(),
});
const loan = z.object({
  id, lender: text, type: z.enum(["personal", "home", "vehicle", "consumer", "card"]), number: text.optional(), openedOn: day, closedOn: day.optional(),
  sanctioned: paise, outstanding: paise, emi: paise.optional(), role: z.enum(["borrower", "joint", "guarantor"]),
});
const family = z
  .object({
    people: z.array(person).min(1).max(20),
    accounts: z.array(account).max(500),
    outside: z.record(id, z.object({ tax: tax.optional(), credit: z.object({ asOf: day, loans: z.array(loan).max(500) }).optional() })),
  })
  .refine((f) => new Set(f.people.map((p) => p.id)).size === f.people.length, "Each person needs their own id.")
  .refine((f) => {
    const known = new Set(f.people.map((p) => p.id));
    return f.accounts.every((a) => a.holderIds.every((h) => known.has(h))) && Object.keys(f.outside).every((p) => known.has(p)) && f.people.every((p) => !p.guardianId || known.has(p.guardianId));
  }, "Every record must belong to a person in the family.");

const answer = z.enum(["linked", "closed", "known", "not_mine", "not_sure", "same", "different"]);

export const checkRequest = z
  .object({
    viewerId: id,
    family,
    answers: z.record(z.string(), z.union([answer, z.object({ answer, amount: paise })])).default({}),
    shares: z.array(z.object({ findingId: z.string(), withId: id, amount: paise.optional() })).max(500).default([]),
  })
  .refine((r) => r.family.people.some((p) => p.id === r.viewerId && !p.guardianId), "The viewer must be an adult in the family.");
