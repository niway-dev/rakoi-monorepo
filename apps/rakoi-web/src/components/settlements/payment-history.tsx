// apps/rakoi-web/src/components/settlements/payment-history.tsx
import { Badge } from "@rakoi/web-ui";
import { PAYMENT_METHODS } from "@rakoi/domain/constants";
import { formatAmount } from "@/lib/format";
import type { PaymentRow } from "@rakoi/api-contract";
import { useTranslations } from "@rakoi/i18n";

export function PaymentHistory({
  payments,
  currencyCode,
}: {
  payments: PaymentRow[];
  currencyCode: string;
}) {
  const t = useTranslations("settlements");

  if (payments.length === 0) return null;

  const paymentMethodLabels: Record<string, string> = {
    [PAYMENT_METHODS.YAPE]: t("paymentMethods.yape"),
    [PAYMENT_METHODS.PLIN]: t("paymentMethods.plin"),
    [PAYMENT_METHODS.CASH]: t("paymentMethods.cash"),
    [PAYMENT_METHODS.TRANSFER]: t("paymentMethods.transfer"),
    [PAYMENT_METHODS.OTHER]: t("paymentMethods.other"),
  };

  const paymentStatusConfig: Record<string, { label: string; className: string }> = {
    payment_submitted: {
      label: t("paymentHistory.awaiting"),
      className: "bg-gold-muted text-gold-400 border-gold-400/20",
    },
    confirmed: {
      label: t("paymentHistory.confirmed"),
      className: "bg-positive-muted text-positive border-positive-border",
    },
    disputed: {
      label: t("paymentHistory.disputed"),
      className: "bg-negative-muted text-negative border-negative-border",
    },
  };

  return (
    <div className="px-4 pb-4 space-y-1.5">
      <p className="text-[10px] uppercase tracking-widest text-fg-muted font-bold">
        {t("paymentHistory.heading")}
      </p>
      {payments.map((p) => {
        const status = paymentStatusConfig[p.status] ?? {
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
              <span className="text-fg-muted">{paymentMethodLabels[p.method] ?? p.method}</span>
            </div>
            <span className="text-fg-muted">
              {new Date(p.createdAt).toLocaleDateString("en-US", {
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
