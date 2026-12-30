"use client";

import { FileText, Landmark, PiggyBank, TrendingUp } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Screen } from "@/components/screen";
import { ButtonLink } from "@/components/button-link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useDemo, useFamilyCheck } from "@/data/store";
import { rupees } from "@/engine/money";
import { startHere } from "@/engine/start-here";
import { openStatement, readStatement, startYearFromFileName } from "@/engine/tax-statement";
import type { TaxStatement } from "@/engine/types";

const ICON = { deposit: PiggyBank, savings: Landmark, demat: TrendingUp };

/** Starts again for another person and after "Start over", so nobody sees someone else's file. */
export default function AddPage() {
  const { viewerId, round } = useDemo();
  return <AddStatement key={`${viewerId} ${round}`} />;
}

function AddStatement() {
  const { viewerId, nameOf } = useFamilyCheck();
  const { addStatement, openSample, askForSample, sampleOpened } = useDemo();
  const [noYear, setNoYear] = useState<unknown>();
  const picker = useRef<HTMLInputElement>(null);
  const [locked, setLocked] = useState<{ text: string; name: string }>();
  const [owner, setOwner] = useState({ pan: "", dateOfBirth: "" });
  const [error, setError] = useState("");
  const [read, setRead] = useState<{ statement: TaxStatement; notRead: string[] }>();
  const [busy, setBusy] = useState(false);

  async function open(text: string, name: string, who?: typeof owner) {
    setError("");
    setBusy(true);
    try {
      const file = await openStatement(text, who);
      setLocked(undefined);
      setOwner({ pan: "", dateOfBirth: "" });
      const year = startYearFromFileName(name);
      readStatement(file, year ?? 2025);
      if (year) keep(file, year);
      else setNoYear(file);
    } catch (e) {
      const message = e instanceof Error ? e.message : "This file could not be read.";
      if (/locked/.test(message)) setLocked({ text, name });
      else setError(message);
    } finally {
      setBusy(false);
    }
  }

  function keep(file: unknown, year: number) {
    const result = readStatement(file, year);
    addStatement(viewerId, result.statement);
    setNoYear(undefined);
    setRead(result);
  }

  async function trySample() {
    if (viewerId !== "rohan") return askForSample();
    setError("");
    setBusy(true);
    try {
      const file = await fetch("/sample/rohan_2025-26_AIS.json");
      if (!file.ok) throw new Error();
      await open(await file.text(), "rohan_2025-26_AIS.json");
    } catch {
      setError("The made-up statement could not be loaded. Check your connection and try again.");
      setBusy(false);
    }
  }

  const opening = useEffectEvent(() => {
    sampleOpened();
    void trySample();
  });
  useEffect(() => {
    if (!openSample) return;
    const soon = setTimeout(opening);
    return () => clearTimeout(soon);
  }, [openSample]);

  if (read) {
    const places = startHere(read.statement);
    return (
      <Screen
        back={{ href: "/demo", label: "Family" }}
        title={places.length === 0 ? "This statement lists no accounts" : places.length === 1 ? "We found 1 place with your money" : `We found ${places.length} places with your money`}
        lead={`From the year April ${read.statement.startYear} to March ${read.statement.startYear + 1}. ${places.length ? "Link the ones you still use." : "Check that you chose the right year."}`}
      >
        <ul className="divide-y overflow-hidden rounded-xl border bg-card empty:hidden">
          {places.map((p) => {
            const Icon = ICON[p.kind];
            return (
              <li key={`${p.name}${p.numberEnds}`} className="flex items-center gap-3.5 px-4 py-3.5">
                <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block leading-snug font-medium">{p.name}</span>
                  <span className="block text-[0.9375rem] text-muted-foreground">{p.numberEnds ? `${p.detail}, ending ${p.numberEnds}` : p.detail}</span>
                </span>
                {p.income > 0 && <span className="figures shrink-0 text-right">{rupees(p.income)}<span className="block text-sm text-muted-foreground">earned</span></span>}
              </li>
            );
          })}
        </ul>
        {read.notRead.length > 0 && <p className="text-muted-foreground">We did not read these sections: {read.notRead.join(", ")}.</p>}
        <ButtonLink href={`/demo/person/${viewerId}`} className="h-12 w-full text-base">
          Compare with my linked accounts
        </ButtonLink>
        <Button variant="outline" className="h-12 w-full text-base" onClick={() => setRead(undefined)}>
          Add a different file
        </Button>
      </Screen>
    );
  }

  return (
    <Screen back={{ href: "/demo", label: "Family" }} title="Add your tax statement" lead={`${nameOf(viewerId)}, this is your Annual Information Statement (AIS). Banks and companies use it to report what they paid you.`}>
      <section className="rounded-xl border bg-card p-4">
        <h2 className="text-xl">Where to get it</h2>
        <ol className="mt-2 list-decimal space-y-1.5 pl-5 marker:text-muted-foreground">
          <li>Sign in at incometax.gov.in.</li>
          <li>Open “Annual Information Statement (AIS)”.</li>
          <li>Choose last year and download the JSON file.</li>
        </ol>
      </section>

      {noYear !== undefined ? (
        <section className="rounded-xl border bg-card p-4" aria-labelledby="year">
          <h2 id="year" className="text-xl">Which year is this statement for?</h2>
          <p className="mt-1 mb-3 text-muted-foreground">The file name does not say. Interest is compared year by year, so this matters.</p>
          <div className="grid gap-2">
            {[2025, 2024, 2023].map((y) => (
              <Button key={y} variant="outline" className="h-12 text-base" onClick={() => keep(noYear, y)}>
                April {y} to March {y + 1}
              </Button>
            ))}
          </div>
        </section>
      ) : locked ? (
        <form
          className="space-y-4 rounded-xl border bg-card p-4"
          onSubmit={(e) => {
            e.preventDefault();
            void open(locked.text, locked.name, owner);
          }}
        >
          <p>This file is locked with your PAN and date of birth. They are used here once and not saved.</p>
          <div className="space-y-1.5">
            <Label htmlFor="pan" className="text-base">PAN</Label>
            <Input id="pan" required autoComplete="off" autoCapitalize="characters" pattern="[A-Za-z]{5}[0-9]{4}[A-Za-z]" title="Ten characters, like ABCDE1234F" className="h-12 text-base uppercase" value={owner.pan} onChange={(e) => setOwner({ ...owner, pan: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="dob" className="text-base">Date of birth</Label>
            <Input id="dob" type="date" required className="h-12 text-base" value={owner.dateOfBirth} onChange={(e) => setOwner({ ...owner, dateOfBirth: e.target.value })} />
          </div>
          <Button type="submit" disabled={busy} className="h-12 w-full text-base">{busy ? "Opening…" : "Open the file"}</Button>
        </form>
      ) : (
        <div className="grid gap-2">
          <input
            ref={picker}
            type="file"
            accept=".json,application/json"
            className="hidden"
            tabIndex={-1}
            aria-label="Tax statement file"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) await open(await file.text(), file.name);
            }}
          />
          <Button disabled={busy} className="h-12 text-base" onClick={trySample}>
            {busy ? "Opening…" : viewerId === "rohan" ? "Try a made-up statement" : "Try Rohan’s made-up statement"}
          </Button>
          <Button variant="outline" disabled={busy} className="h-12 text-base" onClick={() => picker.current?.click()}>
            <FileText aria-hidden /> Choose a file
          </Button>
        </div>
      )}
      {error && <p role="alert" className="rounded-xl bg-gap-soft p-4 text-gap-ink">{error}</p>}
      <p className="text-[0.9375rem] text-muted-foreground">The file is read on this device. It is not uploaded, and closing this tab forgets it.</p>
    </Screen>
  );
}
