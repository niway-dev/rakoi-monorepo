// apps/rakoi-web/src/components/settlements/consolidation-summary.tsx
import { formatAmount } from "@/lib/format";
import type { ConsolidationEntry } from "@/lib/balances";

export function ConsolidationSummary({
  entry,
  currencyCode,
  onComponentClick,
}: {
  entry: ConsolidationEntry;
  currencyCode: string;
  onComponentClick: (pairId: string) => void;
}) {
  const total = entry.components.reduce((s, c) => s + c.amountAbsorbed, 0);
  const redirected = entry.components.filter((c) => !c.isDirect).length;

  return (
    <div className="space-y-3 px-4 pb-4">
      <p className="text-xs text-fg-muted uppercase tracking-widest font-bold">
        This consolidation equals:
      </p>
      <ul className="space-y-1.5">
        {entry.components.map((c) => (
          <li key={c.pairDebt.id}>
            <button
              type="button"
              onClick={() => onComponentClick(c.pairDebt.id)}
              className="w-full text-left flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-surface border border-border hover:border-accent/40 transition-colors cursor-pointer"
            >
              <span className="text-xs text-fg">
                <span className="font-medium">{c.pairDebt.debtorName}</span>
                <span className="text-fg-muted"> → </span>
                <span className="font-medium">{c.pairDebt.creditorName}</span>
                {!c.isDirect && <span className="text-[10px] text-gold-400 ml-2">redirected</span>}
              </span>
              <span className="font-mono text-xs text-accent font-bold tabular-nums">
                {formatAmount(c.amountAbsorbed, currencyCode)}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-surface border border-accent/30 font-mono text-xs">
        <span className="text-fg-muted text-[10px] uppercase tracking-widest">Total</span>
        <span className="text-accent font-extrabold text-sm tabular-nums">
          {formatAmount(total, currencyCode)}
        </span>
      </div>
      {redirected > 0 && (
        <p className="text-[11px] text-fg-secondary">
          💡 Paying {formatAmount(total, currencyCode)} in one transfer avoids{" "}
          {entry.components.length - 1} extra payment{entry.components.length - 1 !== 1 ? "s" : ""}.
        </p>
      )}
    </div>
  );
}
