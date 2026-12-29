import type { Family, LinkedAccount } from "./types";

/** Accounts whose income can appear in this person's records: their own, joint, and their children's. */
export function accountsOf(family: Family, personId: string): LinkedAccount[] {
  const covered = new Set([personId, ...family.people.filter((p) => p.guardianId === personId).map((p) => p.id)]);
  return family.accounts.filter((a) => a.holderIds.some((h) => covered.has(h)));
}
