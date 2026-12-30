# Does a copied deposit hide a missing one?

Test: `tests/copied-deposit.test.ts`. Code: `src/sim/copied-deposit.ts`.

40 people in the outside families have a hidden deposit at a bank where another deposit is already linked. For each, one deposit they did link at that bank was copied, as if a second holder had added it.

| | Found | Only a question | Explained away |
|---|---|---|---|
| No copy | 40 | 0 | 0 |
| Copied, counted twice | 24 | 2 | 14 |
| Copied, counted once | 40 | 0 | 0 |

The copy seems to earn interest too, so it covers the gap that points to the missing deposit.

This test was added after the first run on the outside families, to check the main claim directly. The families are made up.
