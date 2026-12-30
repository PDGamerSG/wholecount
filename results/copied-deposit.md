# Does a copied deposit hide a missing one?

Test: `tests/copied-deposit.test.ts` and `tests/final-review.test.ts`. Code: `src/sim/copied-deposit.ts`.

40 people in the outside families have a hidden deposit at a bank where another deposit is already linked. For each, one deposit they did link at that bank was copied.

| Copy | Counted twice: found | Counted once: found | Only a question | Explained away | Family totals right |
|---|---|---|---|---|---|
| No copy | 40 | 40 | 0 | 0 | 40 |
| Exact copy | 24 | **40** | 0 | 0 | 40 |
| Masked number, other holder first | 24 | **40** | 0 | 0 | 40 |
| No start date | 0 | 0 | 40 | 0 | 0 |
| Another interest rate | 23 | 23 | 17 | 0 | 0 |

The copy seems to earn interest too, so it covers the gap that points to the missing deposit.

In the last two rows the records do not hold enough to join them safely. The engine then keeps both in the total, asks the holder about the copy in all 40 cases, and never says the interest matches.

This test was added after the first run on the outside families, to check the main claim directly. The families are made up.
