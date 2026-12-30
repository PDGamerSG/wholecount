"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import { mehtaFamily } from "@/data/mehta-family";
import { useDemo, useFamilyCheck } from "@/data/store";
import { cn } from "@/lib/utils";

/** The app is a phone screen. On a wide window the demo controls sit beside it. */
export function Frame({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void Promise.resolve(useDemo.persist.rehydrate()).then(() => {
      // A link can name the person, so it also works in a new tab.
      const as = new URLSearchParams(window.location.search).get("as");
      if (as && mehtaFamily.people.some((p) => p.id === as && !p.guardianId)) useDemo.getState().viewAs(as);
      setReady(true);
    });
  }, []);

  return (
    <div className="mx-auto grid min-h-dvh max-w-6xl content-start lg:content-stretch lg:grid-cols-[minmax(0,1fr)_26.5rem] lg:gap-16 lg:px-10">
      <aside className="border-b bg-secondary px-5 py-3 lg:flex lg:flex-col lg:border-0 lg:bg-transparent lg:px-0 lg:py-10">
        <Link href="/" className="-mx-1 mb-1 inline-block rounded-md px-1 text-xl font-[650] tracking-tight [font-stretch:88%] lg:mb-0 lg:self-start lg:text-2xl">
          Wholecount
        </Link>
        <h2 className="mt-16 hidden max-w-[14ch] text-6xl leading-none [font-stretch:80%] lg:block">Whose phone are you holding?</h2>
        <ViewAs />
      </aside>
      <main id="phone" className="pb-safe lg:my-8 lg:h-[calc(100dvh-4rem)] lg:max-h-[54rem] lg:self-center lg:overflow-y-auto lg:rounded-[2rem] lg:border lg:bg-background lg:shadow-[0_1px_0_#fff_inset,0_30px_60px_-30px_rgb(23_38_77/0.35)]">
        <div className={cn(!ready && "invisible")}>
          <Suspense>
            <KeepPlace />
            {children}
          </Suspense>
        </div>
      </main>
    </div>
  );
}

/** On wide screens the phone scrolls inside the page, so the browser does not remember its position. */
function KeepPlace() {
  const path = usePathname();
  const places = useRef(new Map<string, number>());
  const wentBack = useRef(false);
  useEffect(() => {
    const onBack = () => void (wentBack.current = true);
    window.addEventListener("popstate", onBack);
    return () => window.removeEventListener("popstate", onBack);
  }, []);
  useLayoutEffect(() => {
    const el = document.getElementById("phone");
    if (!el) return;
    el.scrollTop = wentBack.current ? (places.current.get(path) ?? 0) : 0;
    wentBack.current = false;
    const remember = () => void places.current.set(path, el.scrollTop);
    el.addEventListener("scroll", remember, { passive: true });
    return () => el.removeEventListener("scroll", remember);
  }, [path]);
  return null;
}

/** What is worth opening on each phone, for someone seeing the demo for the first time. */
const tryThis: Record<string, string> = {
  asha: "Asha’s credit report has a loan she may not know about. Open it and tell Wholecount whether it is hers.",
  dad: "Ramesh’s bank reported more interest than his deposits explain. Share that with Asha, then switch to her phone.",
  mum: "Money from Sunita’s deposit went to a new life insurer. There is a date to decide by.",
  rohan: "Rohan has added one of his three records. Add the made-up tax statement to see where his money is.",
};

function ViewAs() {
  const { adults, viewerId } = useFamilyCheck();
  const { viewAs, reset, statements } = useDemo();
  const hint = statements[viewerId] ? "A tax statement was added here. Open this person to see what it shows, or start over." : tryThis[viewerId];
  return (
    <fieldset className="lg:mt-8 lg:flex lg:max-w-md lg:flex-1 lg:flex-col">
      <legend className="float-left mb-1.5 text-sm font-medium text-muted-foreground lg:sr-only">Whose phone are you holding?</legend>
      <button type="button" onClick={reset} className="float-right -my-2 py-2 text-sm font-medium text-muted-foreground underline-offset-4 hover:underline lg:order-last lg:mt-auto lg:self-start lg:text-base">
        Start over
      </button>
      <div className="clear-both flex flex-wrap items-center gap-1.5">
        {adults.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={p.id === viewerId}
            onClick={() => viewAs(p.id)}
            className="h-10 rounded-full border border-input bg-card px-3 text-base font-medium transition-[transform,background-color] lg:h-12 lg:px-5 lg:text-lg duration-150 ease-out active:scale-[0.97] aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
          >
            {p.name}
          </button>
        ))}
      </div>
      <p className="mt-6 hidden min-h-24 text-xl leading-snug lg:block">{hint}</p>
      <p className="mb-6 hidden text-muted-foreground lg:block">Everyone here is made up. Each person can open only their own findings, and anything shared with them.</p>
    </fieldset>
  );
}
