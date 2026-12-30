import type { Day } from "./types";

const MS = 86_400_000;
const ms = (d: Day) => Date.parse(`${d}T00:00:00Z`);

export const daysBetween = (from: Day, to: Day): number => Math.round((ms(to) - ms(from)) / MS);
export const addDays = (d: Day, n: number): Day => new Date(ms(d) + n * MS).toISOString().slice(0, 10);
/** "1 November 2026" */
export const longDay = (d: Day): string => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(ms(d)));
export const yearStart = (startYear: number): Day => `${startYear}-04-01`;
