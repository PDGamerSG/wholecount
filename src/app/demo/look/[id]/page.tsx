"use client";

import { useParams } from "next/navigation";
import { toast } from "sonner";
import { Screen } from "@/components/screen";
import { Compare } from "@/components/tally";
import { Button } from "@/components/ui/button";
import { choices, day, estimateLine, isOpen, nextSteps, slips, testedLabel } from "@/components/words";
import { useDemo, useFamilyCheck } from "@/data/store";

export default function FindingPage() {
  const id = decodeURIComponent(useParams<{ id: string }>().id);
  const { view, viewerId, adults, nameOf } = useFamilyCheck();
  const { answer, share, unshare, shares } = useDemo();
  const f = view.people.flatMap((p) => p.findings).find((x) => x.id === id);
  if (!f)
    return (
      <Screen back={{ href: "/demo", label: "Family" }} title="You can’t see this one">
        <p>It belongs to someone else in the family, or it is no longer there.</p>
      </Screen>
    );

  const mine = f.personId === viewerId;
  const owner = nameOf(f.personId);
  const chosen = choices(f).find((c) => c.answer === f.answer);
  const steps = nextSteps(f);
  const sharedWith = shares.filter((s) => s.findingId === f.id).map((s) => s.withId);

  return (
    <Screen back={{ href: `/demo/person/${f.personId}`, label: mine ? "What we compared" : `Shared by ${owner}` }} title={f.title} lead={f.why}>
      {!mine && <p className="rounded-xl border bg-card p-4">These are {owner}’s records. “You” here means {owner}.{chosen && ` ${owner} answered: “${chosen.label}”.`}</p>}
      <section className="rounded-xl border bg-card p-4" aria-label="The records side by side">
        <Compare slips={slips(f)} />
      </section>

      {isOpen(f) && f.estimate && <p className="figures rounded-xl bg-gap-soft p-4 text-gap-ink">{estimateLine(f)}</p>}
      {f.verdict !== "explained" && f.actBy && (
        <p className="rounded-xl bg-gap-soft p-4 text-gap-ink">
          <span className="block text-lg font-semibold">Decide by {day(f.actBy)}</span>
          New life policies can usually be cancelled within 30 days of getting the papers. This date counts from the payment, to be safe.
        </p>
      )}

      {mine && (f.verdict !== "explained" || f.kind === "double") && (
        <section aria-live="polite">
          {chosen ? (
            <div className="rounded-xl border bg-card p-4">
              <div className="flex items-start justify-between gap-4">
                <p className="text-lg leading-snug font-semibold">{f.disputed ? "Not settled yet" : chosen.done}</p>
                <Button variant="ghost" className="-mt-1 -mr-2 h-10 px-3 text-base" onClick={() => answer(f, undefined)}>
                  Change
                </Button>
              </div>
              {steps.length > 0 && (
                <ol className="mt-3 list-decimal space-y-2 pl-5 marker:text-muted-foreground">
                  {steps.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ol>
              )}
            </div>
          ) : (
            <>
              <h2 className="mb-3 text-xl">{f.verdict === "explained" ? "Is this wrong?" : "What do you know about it?"}</h2>
              <div className="grid gap-2">
                {choices(f).map((c, i) => (
                  <Button key={c.answer} variant={i === 0 && f.verdict !== "explained" ? "default" : "outline"} className="h-12 text-base" onClick={() => answer(f, c.answer)}>
                    {c.label}
                  </Button>
                ))}
              </div>
            </>
          )}
        </section>
      )}

      {f.tested.length > 0 && (
        <section>
          <h2 className="mb-2 text-xl">Ordinary reasons we checked</h2>
          <ul className="divide-y">
            {f.tested.map((t) => (
              <li key={t.reason} className="flex justify-between gap-4 py-2.5">
                <span>{t.reason}</span>
                <span className={t.fits === true ? "shrink-0 font-medium text-match" : "shrink-0 text-muted-foreground"}>{testedLabel(t.fits, f.verdict === "explained")}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {mine && f.verdict !== "explained" && (
        <section>
          <h2 className="mb-1 text-xl">Ask someone you trust</h2>
          <p className="mb-3 text-muted-foreground">They will see only this one finding.</p>
          <div className="flex flex-wrap gap-2">
            {adults.filter((p) => p.id !== viewerId).map((p) => {
              const on = sharedWith.includes(p.id);
              return (
                <Button
                  key={p.id}
                  variant="outline"
                  aria-pressed={on}
                  className="h-11 rounded-full px-4 text-base aria-pressed:border-match aria-pressed:bg-match-soft aria-pressed:text-match"
                  onClick={(e) => {
                    // The second half of a double click would undo the first.
                    if (e.detail > 1) return;
                    if (on) unshare(f.id, p.id);
                    else share(f, p.id);
                    toast(on ? `${p.name} can no longer see this` : `Shared with ${p.name}`);
                  }}
                >
                  {on ? `Shared with ${p.name}` : p.name}
                </Button>
              );
            })}
          </div>
        </section>
      )}
    </Screen>
  );
}
