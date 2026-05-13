// apps/rakoi-web/src/components/settlements/chain-row.tsx
import { useTranslations } from "@rakoi/i18n";
import { formatAmount } from "@/lib/format";
import { expenseEmoji } from "@/lib/expense-emoji";
import type { ChainRow as ChainRowType } from "@/lib/balances";

export type ChainRowProps = {
  row: ChainRowType;
  currencyCode: string;
  debtorName: string;
  creditorName: string;
};

export function ChainRow({ row, currencyCode, debtorName, creditorName }: ChainRowProps) {
  const t = useTranslations("settlements");
  const isCharge = row.kind === "charge";
  const sign = isCharge ? "+" : "−";
  const colorClass = isCharge ? "text-accent" : "text-gold-400";
  const subjectName = isCharge ? debtorName : creditorName;

  return (
    <div className="flex items-center gap-3 py-2 px-3 rounded-lg bg-surface border border-border">
      <div className="size-9 rounded-md bg-surface-hover flex items-center justify-center text-lg shrink-0">
        {expenseEmoji(row.description)}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-medium text-fg truncate">{row.description}</p>
        <p className="text-[10px] text-fg-muted">
          {t("chain.rowSubtitle", {
            total: formatAmount(row.expenseTotal, currencyCode),
            payer: row.payerName,
          })}
        </p>
      </div>
      <div className="text-right shrink-0">
        <p className={`font-mono text-sm font-bold tabular-nums ${colorClass}`}>
          {sign}
          {formatAmount(row.share, currencyCode)}
        </p>
        <p className="text-[10px] text-fg-muted">
          {isCharge
            ? t("chain.memberShare", { name: subjectName })
            : t("chain.memberConsumed", { name: subjectName })}
        </p>
      </div>
    </div>
  );
}
