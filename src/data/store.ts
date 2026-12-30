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
  /** Set when the made-up statement was asked for on someone else's phone. It is Rohan's, so it opens on his. */
  openSample: boolean;
  askForSample: () => void;
  sampleOpened: () => void;
  /** Goes up on every reset, so open screens drop what they were showing. */
  round: number;
  reset: () => void;
}

const start = { viewerId: "asha", answers: {}, shares: [], statements: {} };

/** Some browsers block storage. Then the demo still works, until the page is reloaded. */
function tabStorage(): Storage {
  try {
    sessionStorage.getItem("");
    return sessionStorage;
  } catch {
    const kept = new Map<string, string>();
    return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) } as Storage;
  }
}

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
      openSample: false,
      askForSample: () => set({ viewerId: "rohan", openSample: true }),
      sampleOpened: () => set({ openSample: false }),
      round: 0,
      reset: () => set((s) => ({ ...start, round: s.round + 1 })),
    }),
    { name: "wholecount-demo", storage: createJSONStorage(tabStorage), skipHydration: true },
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
