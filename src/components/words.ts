import { longDay } from "@/engine/days";
import type { Answer, CheckedFinding, PersonResult } from "@/engine/check";
import { roughRupees, rupees } from "@/engine/money";
import type { Slip } from "./tally";

export const day = longDay;

export { isOpen } from "@/engine/check";

export const testedLabel = (fits: boolean | "unknown", explained: boolean) => (fits === "unknown" ? "Could not check" : !fits ? "Ruled out" : explained ? "This is why" : "Already allowed for");

export function statusLine(p: PersonResult): string {
  if (p.status === "look") return p.toLookAt === 1 ? "1 thing to look at" : `${p.toLookAt} things to look at`;
  if (p.status === "agree") return "Nothing needs a look";
  if (p.status === "partly") return `${p.recordsAdded} of 3 records added`;
  return "Not checked yet";
}

/** The records behind a finding, drawn to one scale. */
export function slips(f: CheckedFinding): Slip[] {
  const [a, b] = f.evidence;
  if (f.kind === "money_move" && f.id.includes(":policy:")) {
    const full = Math.max(a.amount ?? 0, b.amount ?? 0);
    return [
      { label: a.says.replace(/\d{4}-\d\d-\d\d/, (d) => day(d)), amount: a.amount ? rupees(a.amount) : undefined, part: a.amount ? a.amount / full : 0 },
      { label: `Paid to ${f.institution}`, amount: rupees(f.amount), part: f.amount / full },
      ...(f.verdict === "look" ? [{ label: `Earlier payments to ${f.institution}`, part: 0, missing: "None found" }] : []),
    ];
  }
  if (f.kind === "loan" && f.verdict !== "explained")
    return [
      { label: a.says, amount: rupees(a.amount ?? 0), part: 1 },
      { label: "Your bank history", part: 0, missing: f.verdict === "look" ? "No loan money in, no repayments out" : "Does not settle it" },
    ];
  if (f.kind === "double")
    return [
      { label: a.says, amount: rupees(f.amount), part: 1 },
      f.verdict === "explained" ? { label: "A second copy", part: 0, missing: "Left out of the family total" } : { label: b.says, part: 0, missing: "Not sure" },
    ];
  const full = Math.max(a.amount ?? f.amount, 1);
  const has = f.verdict === "explained" ? full : (b.amount ?? 0);
  return [
    { label: a.says, amount: a.amount ? rupees(a.amount) : undefined, part: 1 },
    { label: b.says, amount: b.amount ? rupees(b.amount) : undefined, part: Math.min(has / full, 1), missing: f.verdict === "explained" ? undefined : b.amount ? `${rupees(full - has)} not explained` : "Nothing found" },
  ];
}

export const estimateLine = (f: CheckedFinding) =>
  f.estimate && `About ${roughRupees(f.estimate.low)} to ${roughRupees(f.estimate.high)}, ${f.estimate.assumes.startsWith("held") ? `if ${f.estimate.assumes}` : `from its ${f.estimate.assumes}`}. We never add this to your total.`;

export interface Choice { answer: Answer; label: string; done: string }

export function choices(f: CheckedFinding): Choice[] {
  if (f.kind === "loan")
    return [
      { answer: "not_mine", label: "This is not mine", done: "You said this loan is not yours" },
      { answer: "known", label: "I took this loan", done: "You said this loan is yours" },
      { answer: "not_sure", label: "I'm not sure", done: "You marked this as not sure" },
    ];
  // A copy that was joined can still be split again, if the holder says so.
  if (f.kind === "double" && f.verdict === "explained") return [{ answer: "different", label: "These are two accounts", done: "" }];
  if (f.kind === "double")
    return [
      { answer: "same", label: "Yes, it is one account", done: "You said this is one account, so it is counted once" },
      { answer: "different", label: "No, they are different", done: "You said these are two accounts, so both are counted" },
      { answer: "not_sure", label: "I'm not sure", done: "You marked this as not sure" },
    ];
  if (f.kind === "income")
    return [
      { answer: "known", label: "I know why it stopped", done: "You know why this stopped" },
      { answer: "not_mine", label: "It should still be coming", done: "You said this should still be coming" },
      { answer: "not_sure", label: "I'm not sure", done: "You marked this as not sure" },
    ];
  if (f.kind === "money_move")
    return [
      { answer: "known", label: f.actBy ? "I wanted this policy" : "I know about this", done: f.actBy ? "You said you wanted this policy" : "You know about this" },
      { answer: "not_mine", label: f.actBy ? "I want to cancel it" : "I don't recognise this", done: f.actBy ? "You want to cancel this policy" : "You don't recognise this" },
      { answer: "not_sure", label: "I'm not sure", done: "You marked this as not sure" },
    ];
  return [
    { answer: "linked", label: "It's mine, I'll link it", done: "You will link this account" },
    { answer: "closed", label: "I closed it", done: "You said this account is closed" },
    { answer: "not_mine", label: "This is not mine", done: "You said this account is not yours" },
    { answer: "not_sure", label: "I'm not sure", done: "You marked this as not sure" },
  ];
}

/** What to do next. General steps only, never advice about a product. */
export function nextSteps(f: CheckedFinding): string[] {
  if (f.answer !== "not_mine") return [];
  if (f.kind === "loan")
    return [
      "Raise a dispute with the credit bureau for this loan. Choose “not mine”.",
      `Write to ${f.institution} and ask for the application papers and the account the money went to.`,
      "If you suspect misuse of your PAN, report it at cybercrime.gov.in or call 1930.",
    ];
  if (f.kind === "income")
    return f.id.includes(":pension:")
      ? ["Ask the bank that pays the pension whether this year’s life certificate was accepted. It is due every November.", "If it was missed, submit it now and ask when the payments will start again."]
      : ["Ask whoever pays it whether the payment was sent, and to which account.", "If it was sent, ask your bank to trace it."];
  if (f.kind === "money_move" && f.actBy)
    return [
      "Find the policy papers and the date you received them. The cancellation period usually runs 30 days from that date.",
      `Write to ${f.institution} asking to cancel within the free-look period. Keep proof of the date you sent it.`,
      `We counted from the payment to stay on the safe side, so act by ${day(f.actBy)}.`,
    ];
  if (f.kind === "money_move") return ["Call your bank on the number printed on your card and ask about this payment.", "If you did not approve it, report it at cybercrime.gov.in or call 1930."];
  return ["Ask the bank which PAN and name the account is under.", "If the entry is wrong, mark it as “not mine” in your tax statement so it is corrected at the source."];
}
