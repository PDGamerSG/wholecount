# Outside families

`makeOutsideFamily(seed)` builds two to five adults, sometimes a child. Each adult has two savings accounts, deposits, a tax statement for April 2025 through March 2026 and a credit report. Full statements end on 20 December 2026. Amounts are in paise.

## What needs a question

- **Missing deposit.** An extra deposit contributes interest to one bank’s annual figure. Either the bank is absent or its linked deposits explain only part of the interest. The answer gives the excess interest.
- **Forgotten savings or demat.** A savings interest row names a different account at a familiar bank. A CDSL sale and a demat maintenance fee share an unlinked number.
- **Unrecognised loan.** A personal loan appears on the credit report. Months of statements show neither the advance nor repayments. Ask about the outstanding debt. The records alone cannot prove fraud.
- **Maturity.** A closed deposit has no matching payment or renewal, or its proceeds go straight to a first or single life premium. The answer identifies the deposit by its last four digits.
- **Lost income.** Regular pension or tenant credits disappear for several months across the recipient’s accounts.

## What should reconcile

- Deposits compound quarterly. Reported interest can vary by 0.8%. Quarterly TDS entries repeat annual income. Joint interest belongs to the first holder and a child’s interest to the guardian. Syndicate Bank appears under Canara Bank on the tax statement.
- Two identical deposits have different numbers and separate funding debits. A renewal reinvests the full payout. Early closure reduces the rate by one percentage point.
- A loan payment changes, passes through a collector, matches a separate rent debit or shares its lender with a card. References and payment descriptions distinguish them.
- A pension changes banks but keeps its reference. Salary includes a separate bonus. A renewal premium repeats yearly. A monthly SIP names a mutual fund. A dividend matches linked shares. A failed UPI debit reverses.
- `trueTotal` sums current balances before adding an older file or a joint holder’s copy with overlapping transactions and fresh IDs.

Run `npx tsx src/outside/check.ts` to check seeds 1–100 and print counts without running the engine.
