import type React from "react";

interface LegendProps {
  variant: "inline" | "grid";
}

const LEGEND_ITEMS: { glyph: React.ReactNode; label: string }[] = [
  {
    glyph: <span className="text-fg-muted text-sm">—</span>,
    label: "in split, owes nothing",
  },
  {
    glyph: <span className="font-mono text-[9px] text-fg-muted">n/a</span>,
    label: "not in this expense",
  },
  {
    glyph: <span className="block w-3 h-3 rounded-sm bg-accent opacity-60" />,
    label: "paid this expense",
  },
];

export function Legend({ variant }: LegendProps) {
  if (variant === "inline") return <LegendInline />;
  return <LegendGrid />;
}

function LegendInline() {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2 rounded-md bg-surface-muted border border-border-subtle">
      <span className="text-[9px] uppercase tracking-widest font-mono text-accent">Legend</span>
      {LEGEND_ITEMS.map(({ glyph, label }) => (
        <span key={label} className="flex items-center gap-1.5">
          <span className="inline-flex items-center justify-center w-[18px] h-[18px] rounded bg-surface border border-border-subtle">
            {glyph}
          </span>
          <span className="text-[11px] text-fg-muted">{label}</span>
        </span>
      ))}
    </div>
  );
}

function LegendGrid() {
  return (
    <div className="rounded-md bg-surface-muted border border-border-subtle p-3">
      <div className="text-[9px] uppercase tracking-widest font-mono text-accent mb-2">Legend</div>
      <div className="grid grid-cols-2 gap-2 text-[11px] text-fg-muted">
        {LEGEND_ITEMS.map(({ glyph, label }) => (
          <div key={label} className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-[22px] h-[22px] rounded-md bg-surface border border-border-subtle">
              {glyph}
            </span>
            <span>{label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
