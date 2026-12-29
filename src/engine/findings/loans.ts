import { addDays, daysBetween } from "../days";
import { accountsOf } from "../family";
import { displayName } from "../institutions";
import { rupees } from "../money";
import { mentions, payeeKey } from "../narration";
import type { Family, Finding, LinkedAccount, Loan, Tested, Txn, Verdict } from "../types";
import { findForgottenAccounts, groupBy } from "./accounts";

const TYPE: Record<Loan["type"], string> = { personal: "personal loan", home: "home loan", vehicle: "vehicle loan", consumer: "purchase loan", card: "credit card" };

/** Money of about the right size near the loan date. Only the lender's name makes it proof. */
function moneyReceived(loan: Loan, txns: Txn[]): "named" | "similar" | "no" {
  const near = txns.filter((t) => {
    const days = daysBetween(loan.openedOn, t.date);
    return t.amount > 0 && days >= -2 && days <= 10 && t.amount >= loan.sanctioned * 0.85 && t.amount <= loan.sanctioned * 1.01;
  });
  if (near.some((t) => mentions(t.narration, loan.lender))) return "named";
  return near.length ? "similar" : "no";
}

const MANDATE = /\b(ach|nach|ecs|si|emi|autopay|mandate)\b/i;

function repaid(loan: Loan, txns: Txn[]): boolean {
  const after = txns.filter((t) => t.amount < 0 && t.date >= loan.openedOn);
  if (after.some((t) => mentions(t.narration, loan.lender))) return true;
  // Collection agencies hide the lender's name, so look for one payee taking about the EMI in three months.
  // EMIs leave by standing mandate. Without one, only the exact amount counts, or rent would pass as an EMI.
  const aboutEmi = after.filter((t) => loan.emi && Math.abs(-t.amount - loan.emi) <= (MANDATE.test(t.narration) ? loan.emi * 0.1 : 100));
  return [...groupBy(aboutEmi, (t) => payeeKey(t.narration)).values()].some((g) => new Set(g.map((t) => t.date.slice(0, 7))).size >= 3);
}

/** What the linked bank history could have shown, if it had happened. */
function visible(loan: Loan, banks: LinkedAccount[]) {
  const spans = banks.flatMap((a) => (a.coverage ? [a.coverage] : []));
  return {
    receipt: loan.type !== "consumer" && loan.type !== "card" && spans.some((c) => c.from <= loan.openedOn && c.to >= addDays(loan.openedOn, 5)),
    repayment: spans.some((c) => c.to >= addDays(c.from > loan.openedOn ? c.from : loan.openedOn, 40)),
    start: spans.map((c) => c.from).sort()[0],
  };
}

/** Compares one person's credit report with their own bank history. */
export function findUnknownLoans(family: Family, personId: string): Finding[] {
  const report = family.outside[personId]?.credit;
  if (!report) return [];
  const banks = accountsOf(family, personId).filter((a) => a.kind === "savings" && a.holderIds.includes(personId));
  const txns = banks.flatMap((a) => a.txns ?? []);
  const unlinked = findForgottenAccounts(family, personId).some((f) => f.id.includes(":savings:") && f.verdict !== "explained");

  return report.loans.flatMap((loan): Finding[] => {
    const sees = visible(loan, banks);
    if (loan.closedOn && (!sees.start || loan.closedOn < sees.start)) return [];
    const receipt = moneyReceived(loan, txns);
    const received = receipt === "named";
    const similar = receipt === "similar";
    const paid = repaid(loan, txns);
    const lender = displayName(loan.lender);
    const what = TYPE[loan.type];

    const verdict: Verdict =
      received || paid ? "explained" : loan.role === "guarantor" || !(sees.receipt || sees.repayment) || (similar && !sees.repayment) ? "cannot_tell" : "look";
    const tested: Tested[] = [
      { reason: "The loan money reached a linked account", fits: received || (sees.receipt && !similar ? false : "unknown") },
      { reason: "Repayments leave a linked account", fits: paid || (sees.repayment ? false : "unknown") },
      { reason: "You stood guarantee for someone", fits: loan.role === "guarantor" },
      { reason: "Repaid by someone else in the family. We never search other people's accounts", fits: received || paid ? false : "unknown" },
      { reason: "Paid from a bank account that is not linked", fits: received || paid ? false : unlinked ? "unknown" : false },
    ];
    const why =
      verdict === "explained" ? (received ? "The loan money arrived in an account you linked." : "Repayments leave an account you linked.")
      : loan.role === "guarantor" ? "The report lists you as guarantor, so someone else may be repaying it."
      : similar ? `A similar amount arrived near that date, but the bank text does not name ${lender}${sees.repayment ? ", and no repayments leave your accounts." : "."}`
      : verdict === "cannot_tell" ? "The bank history you linked does not cover this loan, so we cannot compare."
      : `We found no money received from ${lender} and no repayment to them${unlinked ? ". One of your bank accounts is not linked, so check that first." : "."}`;

    return [{
      id: `${personId}:loan:${loan.id}`, personId, kind: "loan", verdict, institution: lender,
      amount: loan.outstanding || loan.sanctioned,
      title: verdict === "explained" ? `${lender} ${what} matches` : `A ${what} from ${lender} you may not know`,
      why,
      evidence: [
        { record: "credit", says: `${lender} says you owe`, amount: loan.outstanding },
        { record: "accounts", says: verdict === "explained" ? "Seen in your bank history" : verdict === "look" ? `No sign of ${rupees(loan.sanctioned)} received or repaid` : "Bank history does not cover it" },
      ],
      tested,
    }];
  });
}
