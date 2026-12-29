# First run on unseen families

This file is a record and is not regenerated. The test families were written after the engine was finished, and the engine ran on them once, unchanged. **This is the result to quote.**

| Method | Problems found | False alarms per family | Extra questions per family |
|---|---|---|---|
| Simple rules | 296/414 (71.5%) | 1.64 | 0.00 |
| Wholecount | 355/414 (85.7%) | 0.90 | 0.26 |

## What it got wrong

- **58 unknown loans missed.** A salary bonus of similar size arrived near the loan date, and the engine took it for the loan money. Fixed afterwards: the amount alone no longer explains a loan.
- **False alarms on home loans** whose EMI changes a little every month. Fixed afterwards.
- **False alarms when a bank changes an account number.** Not fixed. Nothing in the records tells this apart from a second account.

Because these cases were then used to improve the engine, later numbers in `benchmark.md` are no longer an unseen test.
