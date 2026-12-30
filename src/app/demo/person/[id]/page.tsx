"use client";

import { Lock } from "lucide-react";
import { useParams } from "next/navigation";
import { ButtonLink } from "@/components/button-link";
import { FindingList } from "@/components/finding-list";
import { BlindSpots, Screen } from "@/components/screen";
import { isOpen } from "@/components/words";
import { useFamilyCheck } from "@/data/store";

const home = { href: "/demo", label: "Family" };

export default function PersonPage() {
  const { id } = useParams<{ id: string }>();
  const { family, view, nameOf } = useFamilyCheck();
  const p = view.people.find((x) => x.personId === id);
  if (!p) return <Screen back={home} title="We could not find this person">{null}</Screen>;
  const name = nameOf(id);

  if (p.hidden)
    return (
      <Screen back={home} title={p.findings.length ? `${name} shared this with you` : `Only ${name} can see this`}>
        {p.findings.length > 0 && <FindingList findings={p.findings} />}
        <p className="flex gap-3 rounded-xl border bg-card p-4">
          <Lock className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
          <span>
            {name} sees what was found first and decides what to share.
            {p.toLookAt > 0 && " You can ask about it in person."}
          </span>
        </p>
      </Screen>
    );

  const open = p.findings.filter(isOpen);
  const answered = p.findings.filter((f) => !isOpen(f) && f.verdict !== "explained");
  const agree = p.findings.filter((f) => f.verdict === "explained" && !f.disputed);
  const needsStatement = !family.outside[id]?.tax;
  return (
    <Screen
      back={home}
      title={open.length ? "What does not match" : p.findings.length ? "Nothing needs a look in the records we compared" : "Nothing to compare yet"}
      lead={`${p.recordsAdded} of 3 records added: linked accounts, tax statement and credit report.`}
    >
      {open.length > 0 && <FindingList findings={open} />}
      {needsStatement && (
        <ButtonLink href="/demo/add" className="h-12 w-full text-base">
          Add tax statement
        </ButtonLink>
      )}
      {answered.length > 0 && (
        <section>
          <h2 className="mb-3 text-xl">You’ve answered these</h2>
          <FindingList findings={answered} />
        </section>
      )}
      {agree.length > 0 && (
        <section>
          <h2 className="mb-3 text-xl">These agree</h2>
          <FindingList findings={agree} />
        </section>
      )}
      <BlindSpots />
    </Screen>
  );
}
