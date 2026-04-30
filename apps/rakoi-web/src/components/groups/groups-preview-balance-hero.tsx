import { formatAmount } from "@/lib/format";

export type GroupsPreviewBalanceHeroProps = {
  balance: number;
  currencyCode: string;
};

export function GroupsPreviewBalanceHero({ balance, currencyCode }: GroupsPreviewBalanceHeroProps) {
  const owe = balance < 0;
  const owed = balance > 0;
  const settled = balance === 0;

  const label = settled ? "Settled up" : owe ? "You owe" : "Owed to you";
  const accentText = owed ? "text-positive" : owe ? "text-negative" : "text-fg-muted";
  const wrapBg = settled
    ? "bg-surface border-border"
    : owe
      ? "bg-negative/[0.05] border-negative/20"
      : "bg-positive/[0.05] border-positive/20";

  const display = settled
    ? "—"
    : `${owe ? "−" : "+"}${formatAmount(Math.abs(balance), currencyCode)}`;

  return (
    <div
      className={`flex items-center justify-between gap-4 rounded-xl border px-5 py-4 mb-3.5 ${wrapBg}`}
    >
      <div>
        <div className="text-[10px] font-mono text-fg-muted tracking-wider uppercase mb-1">
          {label}
        </div>
        <div className={`text-3xl font-bold font-mono tabular-nums leading-none ${accentText}`}>
          {display}
        </div>
      </div>
      {/* TODO: settle / request actions — not yet implemented
      {!settled && (
        <button
          type="button"
          className={[
            "px-4 py-2.5 rounded-lg text-xs font-bold cursor-pointer text-fg-inverse",
            owe ? "bg-warning" : "bg-positive",
          ].join(" ")}
        >
          {owe ? "Settle now" : "Request"}
        </button>
      )}
      */}
    </div>
  );
}
