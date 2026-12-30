"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";

export function Screen({ back, title, lead, children }: { back?: { href: string; label: string }; title: string; lead?: React.ReactNode; children: React.ReactNode }) {
  useEffect(() => {
    document.title = `${title} | Wholecount`;
  }, [title]);
  return (
    <div className="px-5 pt-5 pb-12">
      {back && (
        <Link href={back.href} className="-ml-2 mb-3 inline-flex h-11 items-center gap-1 rounded-lg px-2 font-medium text-muted-foreground">
          <ChevronLeft className="size-5" aria-hidden />
          {back.label}
        </Link>
      )}
      <h1 className="text-[1.9rem]">{title}</h1>
      {lead && <p className="mt-2 text-muted-foreground">{lead}</p>}
      <div className="mt-6 space-y-8">{children}</div>
    </div>
  );
}

export const BlindSpots = () => (
  <p className="text-[0.9375rem] text-muted-foreground">
    This check compares records. It cannot see PPF, gold, cash or most insurance, and it does not stop a scam while it is happening.
  </p>
);
