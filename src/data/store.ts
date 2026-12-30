"use client";

import { useMemo } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { checkFamily, viewFor, type Answer, type Answers, type Share } from "@/engine/check";
import type { Family, TaxStatement } from "@/engine/types";
import { mehtaFamily } from "./mehta-family";

/** Answers and shares keep the amount that was on screen, so they lapse when a finding changes. */
type Seen = { id: string; amount: number };

interface DemoState {
  viewerId: string;
  answers: Answers;
  shares: Share[];
  statements: Record<string, TaxStatement>;
  viewAs: (id: string) => void;
  answer: (finding: Seen, a: Answer | undefined) => void;
  share: (finding: Seen, withId: string) => void;
  unshare: (findingId: string, withId: string) => void;
  addStatement: (personId: string, s: TaxStatement) => void;
  reset: () => void;
}

const start = { viewerId: "asha", answers: {}, shares: [], statements: {} };

/** Kept in this browser tab only. Closing the tab forgets everything. */
export const useDemo = create<DemoState>()(
  persist(
    (set) => ({
      ...start,
      viewAs: (viewerId) => set({ viewerId }),
      answer: ({ id, amount }, a) =>
        set((s) => {
          const answers = { ...s.answers };
          if (a) answers[id] = { answer: a, amount };
          else delete answers[id];
          return { answers };
        }),
      share: ({ id: findingId, amount }, withId) => set((s) => ({ shares: [...s.shares.filter((x) => x.findingId !== findingId || x.withId !== withId), { findingId, withId, amount }] })),
      unshare: (findingId, withId) => set((s) => ({ shares: s.shares.filter((x) => x.findingId !== findingId || x.withId !== withId) })),
      addStatement: (id, statement) => set((s) => ({ statements: { ...s.statements, [id]: statement } })),
      reset: () => set(start),
    }),
    { name: "wholecount-demo", storage: createJSONStorage(() => sessionStorage), skipHydration: true },
  ),
);

export function useFamilyCheck() {
  const { viewerId, answers, shares, statements } = useDemo();
  return useMemo(() => {
    const family: Family = {
      ...mehtaFamily,
      outside: Object.fromEntries(Object.entries(mehtaFamily.outside).map(([id, r]) => [id, statements[id] ? { ...r, tax: statements[id] } : r])),
    };
    const adults = family.people.filter((p) => !p.guardianId);
    const view = viewFor(viewerId, checkFamily(family, answers), shares);
    return { family, adults, view, viewerId, nameOf: (id: string) => family.people.find((p) => p.id === id)?.name ?? "" };
  }, [viewerId, answers, shares, statements]);
}
