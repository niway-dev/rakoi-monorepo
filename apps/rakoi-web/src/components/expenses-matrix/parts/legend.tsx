import type React from "react";

interface LegendProps {
  variant: "inline" | "grid";
}

export function Legend({ variant }: LegendProps) {
  if (variant === "inline") return <LegendInline />;
  return <LegendGrid />;
}

function LegendInline() {
  return (
    <div className="px-3 py-2 rounded-md bg-surface-muted border border-border-subtle text-[11px] text-fg-muted leading-relaxed">
      <strong className="text-accent">Legend:</strong> <span className="text-fg">2.50</span> =
      participated · <span className="text-fg-muted">—</span> = explicitly skipped ·{" "}
      <span className="text-fg-muted opacity-50">·</span> = not in this expense ·{" "}
      <span className="text-gold-400">$</span>
      <span> = paid the bill</span>
    </div>
  );
}

function LegendGrid() {
  const items: { glyph: React.ReactNode; label: string }[] = [
    {
      glyph: <span className="font-mono text-[11px] text-fg">2.50</span>,
      label: "participated",
    },
    {
      glyph: <span className="text-fg-muted text-sm">—</span>,
      label: "explicitly skipped",
    },
    {
      glyph: <span className="text-fg-muted opacity-50 text-sm">·</span>,
      label: "not in this expense",
    },
    {
      glyph: <span className="inline-block w-1.5 h-1.5 rounded-full bg-gold-400" />,
      label: "paid the bill",
    },
  ];

  return (
    <div className="rounded-md bg-surface-muted border border-border-subtle p-3">
      <div className="text-[9px] uppercase tracking-widest font-mono text-accent mb-2">Legend</div>
      <div className="grid grid-cols-2 gap-2 text-[11px] text-fg-muted">
        {items.map((it) => (
          <div key={it.label} className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-[22px] h-[22px] rounded-md bg-surface border border-border-subtle">
              {it.glyph}
            </span>
            <span>{it.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
