# Wholecount

**[Open the live demo](https://wholecount.pallabdas.me)**

**A money check for the whole family.** Add each person's records and Wholecount shows anything that does not add up.

One rule sits behind everything: *something needs a look when two records that should agree, don't.*

| Record | Who writes it |
|---|---|
| Linked accounts | Banks, funds, demat |
| Yearly tax statement (AIS) | The same institutions, reporting to the tax department |
| Credit report | Lenders |

## What it finds

| Finding | Example |
|---|---|
| **An account nobody linked** | The bank reported ₹1,06,000 interest. The linked deposits explain ₹38,237. |
| **A loan you may not know** | It is in the credit report, but no money came in and no repayment goes out. |
| **One account added twice** | Both parents imported the same joint deposit. It is counted once, so it cannot hide a missing one. |
| **Money that went somewhere unexpected** | A deposit matured, and three days later the money went to a new life insurer. |

Each result is *explained*, *needs a look* or *cannot tell*. A finding goes to its owner first, who can share it with one person.

## How well it works

100 made-up families, written separately from the engine and without sight of its code, run once:

| Method | Hidden accounts found | All problems raised | False alarms per family | Family total right |
|---|---|---|---|---|
| Simple rules | 106/203 | 256/399 | 2.60 | 0/100 |
| **Wholecount** | **203/203** | **354/399** | **0.91** | **100/100** |

**Does a copied deposit really hide a missing one?** In 40 cases from the same families, copying one linked deposit hid 16 of the 40 missing ones. Counting it once brought all 40 back. See [the test](results/copied-deposit.md).

It got some things wrong: it missed 45 of 46 stopped pensions and rents, and one merged bank caused 73 false alarms. Both were then fixed. See [the first run](results/outside-first-run.md) and [the earlier results](results/benchmark.md). These are made-up families, not real-world accuracy.

## Run it

```bash
pnpm install
pnpm dev         # home page at localhost:3000, demo at localhost:3000/demo
pnpm test        # all tests
pnpm benchmark   # the made-up families
```

The graph tests need a Neo4j to talk to. Without one they are skipped.

```bash
docker run -d -p 7687:7687 -e NEO4J_AUTH=neo4j/local-only neo4j:5-community
NEO4J_URI=bolt://localhost:7687 NEO4J_PASSWORD=local-only pnpm test
```

## More

[How it works, choices and limits](docs/ARCHITECTURE.md)

Built for the WealthNest National Case Study Challenge 2026, Track 2, sub-track B. Not connected to WealthNest's systems. All people, balances and findings here are made up.

The tax statement layout and unlocking method come from the MIT-licensed [itd-aisparser](https://github.com/niladridasroy/itd-aisparser).
