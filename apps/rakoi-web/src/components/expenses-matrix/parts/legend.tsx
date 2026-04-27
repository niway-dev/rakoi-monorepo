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
  // The grid variant is added in Task 9 — for now keep a stub so the
  // component file ships complete and `variant="grid"` does not crash if
  // referenced early.
  return (
    <div className="px-3 py-2 rounded-md bg-surface-muted border border-border-subtle text-[11px] text-fg-muted">
      Legend
    </div>
  );
}
