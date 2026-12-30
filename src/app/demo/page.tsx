"use client";

import { ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { FindingList } from "@/components/finding-list";
import { BlindSpots, Screen } from "@/components/screen";
import { Tally } from "@/components/tally";
import { isOpen, statusLine } from "@/components/words";
import { ButtonLink } from "@/components/button-link";
import { useFamilyCheck } from "@/data/store";
import { checkFamily } from "@/engine/check";
import { roughRupees } from "@/engine/money";

export default function FamilyCheck() {
  const { family, view, viewerId, nameOf } = useFamilyCheck();
  const needsStatement = !family.outside[viewerId]?.tax;
  const me = view.people.find((p) => p.personId === viewerId)!;
  const mine = me.findings.filter(isOpen);
  const total = view.people.reduce((s, p) => s + p.toLookAt, 0);
  // Only the number of records compared is shown for others, never what they are.
  const compared = Object.fromEntries(checkFamily(family).people.map((p) => [p.personId, p.findings.length]));

  return (
    <Screen
      title={total === 0 ? "Nothing in your family’s records needs a look" : total === 1 ? "One thing in your family needs a look" : `${total} things in your family need a look`}
      lead={`${roughRupees(view.linkedTotal)} is linked so far. ${view.countedOnce ? `A joint account worth ${roughRupees(view.countedOnce)} was added twice, so we counted it once.` : "Records that don’t agree may mean the real total is different."}`}
    >
      <ul className="divide-y overflow-hidden rounded-xl border bg-card">
        {view.people.map((p) => {
          const own = p.personId === viewerId;
          const marks = own
            ? { list: p.findings, open: new Set(p.findings.filter(isOpen).map((f) => f.id)) }
            : (() => {
                const list = Array.from({ length: compared[p.personId] }, (_, i) => ({ id: `${p.personId}-${i}` }));
                return { list, open: new Set(list.slice(0, p.toLookAt).map((f) => f.id)) };
              })();
          return (
            <li key={p.personId}>
              <Link href={`/demo/person/${p.personId}`} className="flex min-h-20 items-center gap-4 px-4 py-3 transition-colors hover:bg-background active:bg-secondary">
                <span className="min-w-0 flex-1">
                  <span className="block text-lg leading-tight font-semibold">{own ? `${nameOf(p.personId)} (you)` : nameOf(p.personId)}</span>
                  <span className={p.toLookAt ? "font-medium text-gap-ink" : "text-muted-foreground"}>{statusLine(p)}</span>
                </span>
                <Tally findings={marks.list} open={marks.open} className="h-9 w-24 shrink-0" />
                <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="-mt-5 text-[0.9375rem] text-muted-foreground">Each notch is one thing we compared. Gold means the matching half is missing.</p>

      {needsStatement && (
        <section className="rounded-xl bg-primary p-5 text-primary-foreground">
          <h2 className="text-xl">Your check is not complete</h2>
          <p className="mt-1.5 text-primary-foreground/80">Add your tax statement to see which of your accounts nobody has linked yet.</p>
          <ButtonLink href="/demo/add" variant="secondary" className="mt-4 h-11 px-4 text-base">
            <Plus aria-hidden /> Add tax statement
          </ButtonLink>
        </section>
      )}

      {mine.length > 0 && (
        <section>
          <h2 className="mb-3 text-xl">Yours to look at</h2>
          <FindingList findings={mine} />
        </section>
      )}
      {!needsStatement && me.recordsAdded < 3 && <p className="rounded-xl border bg-card p-4">Your credit report is not added yet, so we could not check for loans you may not know.</p>}
      <BlindSpots />
    </Screen>
  );
}
