import { Check, ChevronRight } from "lucide-react";
import Link from "next/link";
import type { CheckedFinding } from "@/engine/check";
import { rupees } from "@/engine/money";
import { isOpen } from "./words";

export function FindingList({ findings }: { findings: CheckedFinding[] }) {
  return (
    <ul className="divide-y overflow-hidden rounded-xl border bg-card">
      {findings.map((f) => (
        <li key={f.id}>
          <Link href={`/demo/look/${encodeURIComponent(f.id)}`} className="flex min-h-16 items-center gap-3 px-4 py-3.5 transition-colors hover:bg-background active:bg-secondary">
            {isOpen(f) ? <span className="mt-1.5 grid w-4 shrink-0 place-items-center self-start"><span className="size-2.5 rounded-[2px] bg-gap" /></span> : <Check className="mt-1 size-4 shrink-0 self-start text-match" strokeWidth={2.5} aria-hidden />}
            <span className="min-w-0 flex-1">
              <span className="block leading-snug font-medium">{f.title}</span>
              <span className="figures block text-[0.9375rem] text-muted-foreground">
                {f.kind === "loan" && f.amount === 0 ? "Nothing owed" : `${rupees(f.amount)}${f.kind === "account" ? (f.verdict !== "explained" && f.evidence[1].amount ? " not explained" : " in the tax statement") : f.kind === "loan" ? " owed" : ""}`}
              </span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}
