# How Wholecount works

## The one rule

Something needs a look when two records that should agree, don't.

```mermaid
flowchart LR
  A[Linked accounts<br/>written by banks] --> E
  T[Tax statement<br/>written by payers] --> E
  C[Credit report<br/>written by lenders] --> E
  E[Match and compare] --> X{Ordinary<br/>reason fits?}
  X -- yes --> OK[Explained]
  X -- no --> L[Needs a look]
  X -- cannot check --> D[Cannot tell]
  L --> O[Owner only]
  D --> O
  O -- owner shares one --> F[One chosen person]
```

## Parts

| Folder | Job |
|---|---|
| `src/engine` | All matching and comparing. Plain functions, no network, no database, no AI. |
| `src/engine/findings` | One file per kind of finding |
| `src/sim` | Made-up families and scoring |
| `src/graph` | Who may see a finding, and lenders denied by several families |
| `src/app` | Home page, phone screens under `/demo`, and one API route |

## How each finding is decided

**Forgotten account.** Group the tax statement by institution. For deposits, work out what the linked ones should have earned between 1 April and 31 March and compare totals, because banks add up all deposits of one person. For savings and demat accounts, compare the digits both sides show.

**Unknown loan.** Look for the loan money arriving and for repayments leaving, in accounts this person holds. Money of a similar size is not proof unless the bank text names the lender.

**Odd money move.** When a deposit ends, find its money. If it left again, ask where: a new deposit, another linked account, someone paid before, or a life insurer never paid before.

## Choices and what they cost

| Choice | Why | Cost |
|---|---|---|
| Fixed rules, no AI in the decision | The same input always gives the same answer, and every answer can be explained | Rules need upkeep |
| Three outcomes, not two | "Cannot tell" is honest when a record is missing | More questions for the family |
| Never search another person's accounts | A finding must not reveal someone else's money | A loan repaid by a spouse raises an alarm |
| Findings go to the owner first | A shared view could expose someone to a controlling relative | The family helper has to ask |
| Statement opened on the device | The file holds a full year of someone's income | No automatic yearly refresh |
| Estimates are never added to the total | Interest alone cannot prove a balance | The total stays incomplete until the family confirms |

## Fitting into WealthNest

| Their app today (checked 29 Dec 2026, version 3.1.0) | Wholecount adds |
|---|---|
| Statement import takes five types, none of them a tax statement | A sixth type |
| The Income Tax tab is a page with a call button | The family check |
| Credit bureau route for loans and cards | A check on each loan it brings in |
| A new user starts from an empty screen | A list of places to link, from one file |

`POST /api/check` takes one family and returns only what the viewer may see. It stores nothing. In a real service the viewer must come from the signed-in session, not from the request.

## Family graph

```
(:Family)-[:HAS_MEMBER]->(:Person)-[:HOLDS]->(:Account)-[:HELD_AT]->(:Institution)
(:Person)-[:HAS_FINDING]->(:Finding)-[:ABOUT]->(:Institution)
(:Finding)-[:SHARED_WITH]->(:Person)
```

It holds no amounts and no account numbers. It is optional: the app and the check run without it.

## Limits

- Every number here comes from made-up families, written by the same person as the engine.
- No real tax statement has been read. The layout comes from public notes, and the deposit-interest rows are assumed to match the savings rows.
- The credit report shape is simplified.
- It cannot see PPF, gold, cash or most insurance.
- Data arrives daily or monthly, so it cannot stop a scam while it is happening.
- The 30-day cancellation period should be checked against the policy and the current rules before real use.
