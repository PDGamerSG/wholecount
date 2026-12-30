"use client";

import { useState } from "react";
import { Compare, type Slip } from "@/components/tally";
import { ButtonLink } from "@/components/button-link";
import { useDemo } from "@/data/store";
import { cn } from "@/lib/utils";

export interface Gap {
  id: string;
  title: string;
  why: string;
  slips: Slip[];
}
export interface StickPerson {
  id: string;
  name: string;
  /** One entry for each thing compared. A gap is something only one side recorded. */
  notches: { id: string; gap?: Gap }[];
}

const cells = (p: StickPerson) => Math.max(p.notches.length, 2);

/** The family's records as one split tally stick. Gold notches open what does not match. */
export function FamilyStick({ people, first }: { people: StickPerson[]; first: string }) {
  const [chosen, setChosen] = useState(first);
  const owner = people.find((p) => p.notches.some((n) => n.id === chosen))!;
  const gap = owner.notches.find((n) => n.id === chosen)!.gap!;

  /** Opens the demo already switched to the person this belongs to. */
  const switchDemo = () => {
    void Promise.resolve(useDemo.persist.rehydrate()).then(() => useDemo.getState().viewAs(owner.id));
  };

  return (
    <>
      <div className="relative overflow-hidden">
        <div className="stick-top h-20 bg-primary sm:h-28" />
        <div className="stick-bottom mt-[3px] h-20 bg-primary sm:h-28" />
        <div className="wrap absolute inset-0">
          <div className="relative h-full">
            <p className="pointer-events-none absolute top-2.5 left-0 text-sm text-primary-foreground/85 sm:top-4 sm:text-base">What banks and lenders reported</p>
            <p className="pointer-events-none absolute bottom-2.5 left-0 text-sm text-primary-foreground/85 sm:bottom-4 sm:text-base">What the family has linked</p>
            <div role="group" aria-label="What does not match in the Mehta family" className="flex h-full">
              {people.map((p) => (
                <div key={p.id} className="relative flex" style={{ flexGrow: cells(p), flexBasis: 0 }}>
                  {p.notches.length === 0 && (
                    <>
                      <span className="absolute top-0 bottom-[calc(50%+1.5px)] left-0 w-screen bg-input" />
                      <span className="absolute top-[calc(50%+1.5px)] bottom-0 left-0 w-screen bg-input" />
                    </>
                  )}
                  {p.notches.map((n) =>
                    n.gap ? (
                      <button
                        key={n.id}
                        type="button"
                        aria-pressed={n.id === chosen}
                        aria-label={`${p.name}: ${n.gap.title}`}
                        onClick={() => setChosen(n.id)}
                        className="group relative h-full flex-1 cursor-pointer outline-none after:absolute after:inset-y-0 after:-inset-x-1 after:rounded-md focus-visible:after:outline-3 focus-visible:after:-outline-offset-3 focus-visible:after:outline-white"
                      >
                        <span className="notch notch-up bg-gap transition-transform duration-200 ease-out group-hover:scale-125 group-focus-visible:scale-125 group-aria-pressed:scale-[1.45]" />
                        <span className="absolute top-1/2 left-1/2 mt-3 size-2 -translate-x-1/2 scale-0 rounded-full bg-gap transition-transform duration-200 ease-out group-focus-visible:scale-100 group-aria-pressed:scale-100" />
                      </button>
                    ) : (
                      <span key={n.id} className="relative h-full flex-1" aria-hidden>
                        <span className="notch notch-up bg-background" />
                        <span className="notch notch-down bg-background" />
                      </span>
                    ),
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="wrap">
        <div className="flex pt-2.5 text-[0.9375rem] sm:text-base" aria-hidden>
          {people.map((p) => (
            <p key={p.id} className="min-w-0" style={{ flexGrow: cells(p), flexBasis: 0 }}>
              <span className={cn("block font-semibold", p.id !== owner.id && "text-muted-foreground")}>{p.name}</span>
              {p.notches.length === 0 && <span className="block text-sm leading-tight text-muted-foreground">Not checked</span>}
            </p>
          ))}
        </div>

        <div className="mt-8 grid gap-8 lg:mt-10 lg:min-h-64 lg:grid-cols-[5fr_6fr] lg:gap-16" aria-live="polite">
          <div>
            <h2 className="text-[1.65rem] lg:text-[2rem]">{gap.title}</h2>
            <p className="mt-3 max-w-[46ch] text-lg text-muted-foreground">{gap.why}</p>
            <ButtonLink href={`/demo/look/${encodeURIComponent(gap.id)}?as=${owner.id}`} onClick={switchDemo} variant="outline" className="mt-5 h-12 bg-card px-5 text-base">
              See it on {owner.name}’s phone
            </ButtonLink>
          </div>
          <div key={gap.id} className="self-start rounded-xl border bg-card p-5 sm:p-6">
            <Compare slips={gap.slips} />
          </div>
        </div>
      </div>
    </>
  );
}
