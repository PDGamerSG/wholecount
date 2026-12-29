import { daysBetween, yearStart } from "./days";
import type { Day, LinkedAccount, Paise } from "./types";

/** Value of a deposit after some days, compounded every quarter as Indian banks do. */
function valueAfter(principal: Paise, ratePct: number, days: number): number {
  return principal * (1 + ratePct / 400) ** ((4 * days) / 365);
}

const earliest = (days: (Day | undefined)[]) => days.filter((d): d is Day => !!d).sort()[0];

/** Interest a linked deposit should have earned inside one tax year. */
export function interestInYear(account: LinkedAccount, startYear: number): Paise {
  const { principal, ratePct, openedOn } = account;
  if (!principal || !ratePct || !openedOn) return 0;
  const from = openedOn > yearStart(startYear) ? openedOn : yearStart(startYear);
  const to = earliest([account.closedOn, account.maturesOn, yearStart(startYear + 1)])!;
  if (to <= from) return 0;
  return Math.round(
    valueAfter(principal, ratePct, daysBetween(openedOn, to)) - valueAfter(principal, ratePct, daysBetween(openedOn, from)),
  );
}

/** Interest a deposit earned over its whole life so far. Some issuers report it all in one year. */
export function interestSinceOpening(account: LinkedAccount, startYear: number): Paise {
  const { principal, ratePct, openedOn } = account;
  if (!principal || !ratePct || !openedOn) return 0;
  const to = earliest([account.closedOn, account.maturesOn, yearStart(startYear + 1)])!;
  return to <= openedOn ? 0 : Math.round(valueAfter(principal, ratePct, daysBetween(openedOn, to)) - principal);
}
