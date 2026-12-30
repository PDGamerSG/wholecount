# Benchmark

Made-up families with known, planted problems. Run it with `pnpm benchmark`.

## Everyday families

200 families, 800 adults, 504 planted problems. 12.9 ms per family.

| Method | Problems found | False alarms | Extra questions |
|---|---|---|---|
| Simple rules | 367/504 (72.8%) | 265 (1.32 per family) | 0 (0.00 per family) |
| Wholecount | 502/504 (99.6%) | 0 (0.00 per family) | 60 (0.30 per family) |

| Problem | Planted | Simple rules | Wholecount |
|---|---|---|---|
| demat account | 47 | 18 | 47 |
| deposit at a linked bank | 54 | 0 | 52 |
| deposit at a new bank | 91 | 86 | 91 |
| missing proceeds | 51 | 51 | 51 |
| new insurance policy | 51 | 51 | 51 |
| savings account | 81 | 80 | 81 |
| shares | 28 | 28 | 28 |
| unknown loan | 53 | 53 | 53 |
| unknown payee | 48 | 0 | 48 |

## Hard families

100 families, 400 adults, 256 planted problems. 18.7 ms per family.

| Method | Problems found | False alarms | Extra questions |
|---|---|---|---|
| Simple rules | 188/256 (73.4%) | 278 (2.78 per family) | 0 (0.00 per family) |
| Wholecount | 253/256 (98.8%) | 59 (0.59 per family) | 259 (2.59 per family) |

| Problem | Planted | Simple rules | Wholecount |
|---|---|---|---|
| demat account | 28 | 9 | 28 |
| deposit at a linked bank | 24 | 0 | 23 |
| deposit at a new bank | 61 | 57 | 60 |
| missing proceeds | 22 | 22 | 22 |
| new insurance policy | 21 | 21 | 21 |
| savings account | 41 | 37 | 41 |
| shares | 18 | 18 | 18 |
| unknown loan | 24 | 24 | 23 |
| unknown payee | 17 | 0 | 17 |

## Unseen families

100 families, 400 adults, 414 planted problems. 15.7 ms per family.

| Method | Problems found | False alarms | Extra questions |
|---|---|---|---|
| Simple rules | 296/414 (71.5%) | 164 (1.64 per family) | 0 (0.00 per family) |
| Wholecount | 413/414 (99.8%) | 42 (0.42 per family) | 27 (0.27 per family) |

| Problem | Planted | Simple rules | Wholecount |
|---|---|---|---|
| demat account | 21 | 10 | 21 |
| deposit at a linked bank | 26 | 0 | 26 |
| deposit at a new bank | 96 | 93 | 95 |
| missing proceeds | 17 | 17 | 17 |
| new insurance policy | 75 | 25 | 75 |
| savings account | 35 | 33 | 35 |
| shares | 16 | 16 | 16 |
| unknown loan | 102 | 102 | 102 |
| unknown payee | 26 | 0 | 26 |
