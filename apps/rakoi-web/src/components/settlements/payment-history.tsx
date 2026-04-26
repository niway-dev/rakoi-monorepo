// apps/rakoi-web/src/components/settlements/payment-history.tsx
import { Badge } from "@rakoi/web-ui";
import { PAYMENT_METHODS } from "@rakoi/domain/constants";
import { formatAmount } from "@/lib/format";
import type { PaymentRow } from "@/server-functions/get-group-balances";

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  [PAYMENT_METHODS.YAPE]: "Yape",
  [PAYMENT_METHODS.PLIN]: "Plin",
  [PAYMENT_METHODS.CASH]: "Cash",
  [PAYMENT_METHODS.TRANSFER]: "Transfer",
  [PAYMENT_METHODS.OTHER]: "Other",
};

const PAYMENT_STATUS_CONFIG: Record<string, { label: string; className: string }> = {
  payment_submitted: {
    label: "Awaiting",
    className: "bg-gold-muted text-gold-400 border-gold-400/20",
  },
  confirmed: {
    label: "Confirmed",
    className: "bg-positive-muted text-positive border-positive-border",
  },
  disputed: {
    label: "Disputed",
    className: "bg-negative-muted text-negative border-negative-border",
  },
};

export function PaymentHistory({
  payments,
  currencyCode,
}: {
  payments: PaymentRow[];
  currencyCode: string;
}) {
  if (payments.length === 0) return null;

  return (
    <div className="px-4 pb-4 space-y-1.5">
      <p className="text-[10px] uppercase tracking-widest text-fg-muted font-bold">Payments</p>
      {payments.map((p) => {
        const status = PAYMENT_STATUS_CONFIG[p.status] ?? {
          label: p.status,
          className: "bg-surface text-fg-muted border-border",
        };
        return (
          <div
            key={p.id}
            className="flex items-center justify-between py-1.5 px-2.5 bg-surface-hover/50 rounded-lg text-xs"
          >
            <div className="flex items-center gap-2">
              <Badge className={`text-[10px] ${status.className}`}>{status.label}</Badge>
              <span className="font-medium text-fg">{formatAmount(p.amount, currencyCode)}</span>
              <span className="text-fg-muted">{PAYMENT_METHOD_LABELS[p.method] ?? p.method}</span>
            </div>
            <span className="text-fg-muted">
              {new Date(p.createdAt).toLocaleDateString("es-PE", {
                month: "short",
                day: "numeric",
              })}
            </span>
          </div>
        );
      })}
    </div>
  );
}
