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
          <Link href={`/look/${encodeURIComponent(f.id)}`} className="flex min-h-16 items-center gap-3 px-4 py-3.5 active:bg-secondary">
            {isOpen(f) ? <span className="mt-0.5 size-2.5 shrink-0 self-start rounded-[2px] bg-gap [margin-top:0.45rem]" /> : <Check className="size-4 shrink-0 text-match" aria-hidden />}
            <span className="min-w-0 flex-1">
              <span className="block leading-snug font-medium">{f.title}</span>
              <span className="figures block text-[0.9375rem] text-muted-foreground">
                {rupees(f.amount)}
                {f.kind === "account" ? " in the tax statement" : f.kind === "loan" ? " owed" : ""}
              </span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}
