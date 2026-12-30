# First run on families written by someone else

This file is a record and is not regenerated. **This is the result to quote.**

An independent author wrote 100 made-up families from the data types alone, without reading the engine, its tests or the earlier families (`src/outside`). The engine was finished before it saw them and was run on them unchanged.

| Method | Problems raised | As an alert | As a question | False alarms per family | Extra questions per family | Family total right |
|---|---|---|---|---|---|---|
| Simple rules | 256/399 (64.2%) | 256 | 0 | 2.60 | 0.00 | 0/100 |
| Wholecount | 354/399 (88.7%) | 326 | 28 | 0.91 | 0.62 | 100/100 |

"Simple rules" matches names only and adds up every record it is given. Every family has at least one account that was added twice.

## By problem

| Problem | Planted | Simple rules | Wholecount |
|---|---|---|---|
| Deposit at a bank that is already linked | 40 | 2 | 40 |
| Deposit at a bank that is not linked | 60 | 60 | 60 |
| Forgotten savings account | 47 | 1 | 47 |
| Forgotten demat account | 56 | 43 | 56 |
| **All hidden accounts** | **203** | **106** | **203** |
| Loan the person did not take | 50 | 50 | 50 |
| Deposit money that never arrived | 45 | 45 | 45 |
| Deposit money that went to a new life policy | 55 | 55 | 27, and 28 as a question |
| Rent that stopped | 21 | 0 | 1 |
| Pension that stopped | 25 | 0 | 0 |

## What it got wrong

- **Stopped income: 45 of 46 missed.** Real bank text such as "BY PEN CR/CPPC/PPO-7554" was not recognised as a pension, and one tenant's rent arrived under two different texts.
- **73 false alarms from one merged bank.** The family had linked "Syndicate Bank" and the tax statement said "Canara Bank". The engine only knew the merger in the other direction.
- **11 false alarms from a bank's tax office name,** "Union Bank of India - TDS Cell".
- 7 other false alarms.

These were then used to improve the engine, so later numbers on the same families are not an unseen test.

## Note on scoring

The scoring rules were corrected once after the engine ran, because they did not recognise demat accounts and insurers by name. The correction applies to both methods. The engine was not changed.
