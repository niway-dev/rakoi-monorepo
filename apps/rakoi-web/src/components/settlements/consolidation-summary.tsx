// apps/rakoi-web/src/components/settlements/consolidation-summary.tsx
import { formatAmount } from "@/lib/format";
import type { ConsolidationEntry } from "@/lib/balances";

export function ConsolidationSummary({
  entry,
  currencyCode,
  consolidatedCreditorName,
  onComponentClick,
}: {
  entry: ConsolidationEntry;
  currencyCode: string;
  consolidatedCreditorName: string;
  onComponentClick: (pairId: string) => void;
}) {
  const total = entry.components.reduce((s, c) => s + c.amountAbsorbed, 0);
  const count = entry.components.length;

  return (
    <div className="space-y-3 px-4 pt-4 pb-4">
      <p className="text-xs text-fg-muted uppercase tracking-widest font-bold">
        {count === 1 ? "Covers your debt with:" : "Covers your debts with:"}
      </p>
      <ul className="space-y-1.5">
        {entry.components.map((c) => (
          <li key={c.pairDebt.id}>
            <button
              type="button"
              onClick={() => onComponentClick(c.pairDebt.id)}
              className="w-full text-left flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-surface border border-border hover:border-accent/40 transition-colors cursor-pointer"
            >
              <span className="text-xs text-fg font-medium">{c.pairDebt.creditorName}</span>
              <span className="font-mono text-xs text-accent font-bold tabular-nums">
                {formatAmount(c.amountAbsorbed, currencyCode)}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="text-[11px] text-fg-secondary">
        {count === 1
          ? `💡 Instead of paying ${entry.components[0]!.pairDebt.creditorName} directly, paying ${consolidatedCreditorName} settles the same debt — fewer transfers for the group.`
          : `💡 Instead of ${count} separate payments, paying ${consolidatedCreditorName} ${formatAmount(total, currencyCode)} covers all of this in one transfer.`}
      </p>
    </div>
  );
}
