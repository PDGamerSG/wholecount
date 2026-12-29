"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useDemo, useFamilyCheck } from "@/data/store";
import { cn } from "@/lib/utils";

/** The app is a phone screen. On a wide window the demo controls sit beside it. */
export function Frame({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void Promise.resolve(useDemo.persist.rehydrate()).then(() => setReady(true));
  }, []);
  return (
    <div className="mx-auto grid min-h-dvh max-w-6xl content-start lg:content-stretch lg:grid-cols-[minmax(0,1fr)_26.5rem] lg:gap-16 lg:px-10">
      <aside className="border-b bg-secondary px-5 py-3 lg:flex lg:flex-col lg:justify-center lg:border-0 lg:bg-transparent lg:p-0">
        <Link href="/" className="hidden text-5xl font-[650] tracking-tight [font-stretch:88%] lg:block">
          Wholecount
        </Link>
        <p className="mt-4 hidden max-w-md text-xl leading-snug text-muted-foreground lg:block">
          Your family’s accounts, tax statements and credit reports, compared with each other. When two records that should agree don’t, the person they belong to finds out.
        </p>
        <ViewAs />
        <p className="mt-6 hidden max-w-md text-muted-foreground lg:block">
          The Mehta family is made up. Switch people to see what each of them can and cannot see.
        </p>
      </aside>
      <main className="pb-safe lg:my-8 lg:h-[calc(100dvh-4rem)] lg:max-h-[54rem] lg:self-center lg:overflow-y-auto lg:rounded-[2rem] lg:border lg:bg-background lg:shadow-[0_1px_0_#fff_inset,0_30px_60px_-30px_rgb(23_38_77/0.35)]">
        <div className={cn(!ready && "invisible")}>
          <Suspense>{children}</Suspense>
        </div>
      </main>
    </div>
  );
}

function ViewAs() {
  const { adults, viewerId } = useFamilyCheck();
  const { viewAs, reset } = useDemo();
  return (
    <fieldset className="lg:mt-10 lg:max-w-md">
      <legend className="float-left mb-1.5 text-sm font-medium text-muted-foreground lg:mb-2 lg:text-base">Demo: whose phone is this?</legend>
      <button type="button" onClick={reset} className="float-right text-sm font-medium text-muted-foreground underline-offset-4 hover:underline lg:text-base">
        Start over
      </button>
      <div className="clear-both flex flex-wrap items-center gap-1.5">
        {adults.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={p.id === viewerId}
            onClick={() => viewAs(p.id)}
            className="h-10 rounded-full border border-input bg-card px-3 text-base lg:px-4 font-medium transition-transform duration-150 ease-out active:scale-[0.97] aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
          >
            {p.name}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
