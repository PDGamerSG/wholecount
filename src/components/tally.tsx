import type { CheckedFinding } from "@/engine/check";

/**
 * A split tally: two halves of one stick, one per record. Each notch is one thing compared.
 * Where both records agree the notches meet. Where they do not, one side is uncut.
 */
export function Tally({ findings, open, className }: { findings: Pick<CheckedFinding, "id">[]; open: Set<string>; className?: string }) {
  const shown = findings.slice(0, 9);
  const width = 96;
  const step = width / (shown.length + 1);
  const cut = (y: number, dir: 1 | -1) => (x: number) => `${x - 5},${y} ${x},${y + dir * 8} ${x + 5},${y}`;
  const above = cut(17, -1);
  const below = cut(19, 1);
  return (
    <svg viewBox={`0 0 ${width} 36`} className={className} aria-hidden="true">
      <rect x="0" y="3" width={width} height="14" rx="2" className={shown.length ? "fill-primary" : "fill-input"} />
      <rect x="0" y="19" width={width} height="14" rx="2" className={shown.length ? "fill-primary" : "fill-input"} />
      {shown.map((f, i) => {
        const x = step * (i + 1);
        const isOpen = open.has(f.id);
        return (
          <g key={f.id}>
            <polygon points={above(x)} className={isOpen ? "fill-gap" : "fill-card"} />
            {!isOpen && <polygon points={below(x)} className="fill-card" />}
          </g>
        );
      })}
    </svg>
  );
}

export interface Slip {
  label: string;
  amount?: string;
  /** Share of the full width that this record accounts for, from 0 to 1. */
  part: number;
  missing?: string;
}

/** Two or three records drawn to the same scale. What one record has and the other lacks is left open. */
export function Compare({ slips }: { slips: Slip[] }) {
  return (
    <div className="space-y-4">
      {slips.map((s) => (
        <div key={s.label}>
          <div className="mb-1.5 flex items-baseline justify-between gap-4">
            <span className="text-[0.9375rem] leading-snug text-muted-foreground">{s.label}</span>
            {s.amount && <span className="figures shrink-0 font-semibold">{s.amount}</span>}
          </div>
          <div className="flex h-9 gap-1">
            {s.part > 0 && <div className="rounded-sm bg-primary" style={{ width: `${s.part * 100}%` }} />}
            {s.missing && (
              <div className="gap-opens figures flex min-w-0 flex-1 items-center rounded-sm border-2 border-dashed border-gap bg-gap-soft px-2.5 text-sm font-semibold text-gap-ink">
                <span className="truncate">{s.missing}</span>
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
