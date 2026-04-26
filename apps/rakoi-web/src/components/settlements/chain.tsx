// apps/rakoi-web/src/components/settlements/chain.tsx
import { formatAmount } from "@/lib/format";
import { ChainRow } from "./chain-row";
import type { PairDebt, ChainRow as ChainRowType } from "@/lib/balances";

export type ChainProps = {
  pair: PairDebt;
  rows: ChainRowType[];
  currencyCode: string;
};

export function Chain({ pair, rows, currencyCode }: ChainProps) {
  const charges = rows.filter((r) => r.kind === "charge");
  const credits = rows.filter((r) => r.kind === "credit");
  const chargeTotal = charges.reduce((s, r) => s + r.share, 0);
  const creditTotal = credits.reduce((s, r) => s + r.share, 0);

  return (
    <div className="space-y-3 px-4 pb-4">
      <p className="text-xs text-fg-secondary leading-relaxed">
        <span className="font-medium text-fg">{pair.debtorName}</span> consumed shares in{" "}
        <span className="font-bold">{charges.length}</span> expense{charges.length !== 1 ? "s" : ""}
        {credits.length > 0 && (
          <>
            {" "}
            and paid for <span className="font-bold">{credits.length}</span> share
            {credits.length !== 1 ? "s" : ""} that {pair.creditorName} consumed
          </>
        )}
        .
      </p>

      <div className="space-y-1.5">
        {rows.map((row) => (
          <ChainRow
            key={`${row.kind}-${row.expenseId}-${row.payerId}`}
            row={row}
            currencyCode={currencyCode}
            debtorName={pair.debtorName}
            creditorName={pair.creditorName}
          />
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 px-3 py-2 rounded-lg bg-surface border border-accent/30 font-mono text-xs tabular-nums">
        <span className="text-fg-muted text-[10px] uppercase tracking-widest">Sum</span>
        <span className="text-accent font-bold">+{formatAmount(chargeTotal, currencyCode)}</span>
        {credits.length > 0 && (
          <>
            <span className="text-fg-muted">−</span>
            <span className="text-gold-400 font-bold">
              {formatAmount(creditTotal, currencyCode)}
            </span>
          </>
        )}
        <span className="text-fg-muted">=</span>
        <span className="text-accent font-extrabold text-sm">
          {formatAmount(pair.netAmount, currencyCode)}
        </span>
      </div>
    </div>
  );
}
