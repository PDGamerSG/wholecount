import type { Paise } from "./types";

const whole = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

export const rupees = (p: Paise): string => `₹${whole.format(Math.round(p / 100))}`;

/** "₹9.1 lakh", for sizes that are only an estimate. */
export function roughRupees(p: Paise): string {
  const r = p / 100;
  if (r >= 1e7) return `₹${(r / 1e7).toFixed(1)} crore`;
  if (r >= 1e5) return `₹${(r / 1e5).toFixed(1)} lakh`;
  return `₹${whole.format(Math.round(r / 1000) * 1000)}`;
}
