import { useState } from "react";
import { toast } from "sonner";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button, Card, CardContent } from "@rakoi/web-ui";
import { Layers } from "lucide-react";
import { CURRENCY_INFO, PAYMENT_METHODS } from "@rakoi/domain/constants";
import type { Currency, PaymentMethod } from "@rakoi/domain/constants";
import type { SettlementRow } from "@/server-functions/get-group-balances";
import { payAllSettlements } from "@/server-functions/pay-all-settlements";
import { groupDetailKeys } from "@/hooks/use-group-detail";
import { groupKeys } from "@/hooks/use-groups";
import { track, captureException } from "@/lib/analytics";

const BALANCE_KEYS_ALL = ["group-balances"] as const;

const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  [PAYMENT_METHODS.YAPE]: "Yape",
  [PAYMENT_METHODS.PLIN]: "Plin",
  [PAYMENT_METHODS.CASH]: "Cash",
  [PAYMENT_METHODS.TRANSFER]: "Transfer",
  [PAYMENT_METHODS.OTHER]: "Other",
};

function formatAmount(amount: number, currencyCode: string): string {
  const info = CURRENCY_INFO[currencyCode as Currency];
  if (!info) return `${amount}`;
  const value = (amount / 100).toFixed(info.decimalPlaces);
  return `${info.symbol}${value}`;
}

export function AccumulatedDebtsSection({
  settlements,
  currencyCode,
  groupId,
  currentMemberId,
}: {
  settlements: SettlementRow[];
  currencyCode: string;
  groupId: string;
  currentMemberId: string | undefined;
}) {
  const queryClient = useQueryClient();

  // Group outstanding settlements by creditor where current user is debtor
  const outstandingByCreditor = new Map<
    string,
    { creditorId: string; creditorName: string; settlements: SettlementRow[]; total: number }
  >();

  for (const s of settlements) {
    if (s.debtorId !== currentMemberId) continue;
    if (s.remainingAmount <= 0) continue;

    const existing = outstandingByCreditor.get(s.creditorId);
    if (existing) {
      existing.settlements.push(s);
      existing.total += s.remainingAmount;
    } else {
      outstandingByCreditor.set(s.creditorId, {
        creditorId: s.creditorId,
        creditorName: s.creditorName,
        settlements: [s],
        total: s.remainingAmount,
      });
    }
  }

  if (outstandingByCreditor.size === 0) return null;

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: [...BALANCE_KEYS_ALL] });
    queryClient.invalidateQueries({ queryKey: groupDetailKeys.all });
    queryClient.invalidateQueries({ queryKey: groupKeys.all });
  };

  return (
    <section className="mb-6">
      <h2 className="font-display font-bold text-base text-fg mb-3">
        <Layers className="inline size-4 mr-1.5 text-fg-muted" />
        Accumulated Debts
      </h2>
      <div className="space-y-3">
        {Array.from(outstandingByCreditor.values()).map((group) => (
          <AccumulatedDebtCard
            key={group.creditorId}
            group={group}
            currencyCode={currencyCode}
            groupId={groupId}
            invalidateAll={invalidateAll}
          />
        ))}
      </div>
    </section>
  );
}

function AccumulatedDebtCard({
  group: debtGroup,
  currencyCode,
  groupId,
  invalidateAll,
}: {
  group: {
    creditorId: string;
    creditorName: string;
    settlements: SettlementRow[];
    total: number;
  };
  currencyCode: string;
  groupId: string;
  invalidateAll: () => void;
}) {
  const [payMethod, setPayMethod] = useState<string>("");
  const [showPayOptions, setShowPayOptions] = useState(false);

  const payAllMutation = useMutation({
    mutationFn: async (mode: "all" | "latest") => {
      if (!payMethod) throw new Error("Select a payment method");
      const result = await payAllSettlements({
        data: {
          groupId,
          creditorId: debtGroup.creditorId,
          method: payMethod,
          mode,
        },
      });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: (data, mode) => {
      track(mode === "all" ? "pay_all_settlements" : "pay_latest_settlement");
      invalidateAll();
      toast.success(
        `${data?.payments} payment${(data?.payments ?? 0) > 1 ? "s" : ""} submitted — awaiting confirmation`,
      );
      setShowPayOptions(false);
      setPayMethod("");
    },
    onError: (err: Error) => {
      captureException(err, { source: "pay_all_settlements", groupId });
      toast.error(err.message || "Failed to submit payments");
    },
  });

  const latestSettlement = debtGroup.settlements[0];

  return (
    <Card>
      <CardContent className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-fg">You owe {debtGroup.creditorName}</p>
            <p className="font-display font-bold text-base text-gold-400">
              {formatAmount(debtGroup.total, currencyCode)}
            </p>
          </div>
          <span className="text-xs text-fg-muted">
            {debtGroup.settlements.length} period{debtGroup.settlements.length > 1 ? "s" : ""}
          </span>
        </div>

        {/* Per-period breakdown */}
        <div className="space-y-1">
          {debtGroup.settlements.map((s) => (
            <div key={s.id} className="flex items-center justify-between text-xs">
              <span className="text-fg-muted">
                {new Date(s.createdAt).toLocaleDateString("es-PE", {
                  month: "short",
                  day: "numeric",
                })}
              </span>
              <span className="text-fg-secondary">
                {formatAmount(s.remainingAmount, currencyCode)}
                {s.status === "partially_paid" && (
                  <span className="text-fg-muted ml-1">
                    of {formatAmount(s.originalAmount, currencyCode)}
                  </span>
                )}
              </span>
            </div>
          ))}
        </div>

        <hr className="border-border" />

        {!showPayOptions ? (
          <div className="flex gap-2">
            <Button variant="positive" size="sm" onClick={() => setShowPayOptions(true)}>
              Pay All {formatAmount(debtGroup.total, currencyCode)}
            </Button>
            {debtGroup.settlements.length > 1 && latestSettlement && (
              <Button variant="outline" size="sm" onClick={() => setShowPayOptions(true)}>
                Pay Latest {formatAmount(latestSettlement.remainingAmount, currencyCode)}
              </Button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div>
              <p className="text-xs text-fg-secondary mb-1.5">Payment method:</p>
              <div className="flex flex-wrap gap-2">
                {Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => (
                  <Button
                    key={value}
                    variant={payMethod === value ? "default" : "outline"}
                    size="sm"
                    onClick={() => setPayMethod(value)}
                  >
                    {label}
                  </Button>
                ))}
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                variant="positive"
                size="sm"
                onClick={() => payAllMutation.mutate("all")}
                disabled={payAllMutation.isPending || !payMethod}
              >
                {payAllMutation.isPending
                  ? "..."
                  : `Pay All ${formatAmount(debtGroup.total, currencyCode)}`}
              </Button>
              {debtGroup.settlements.length > 1 && latestSettlement && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => payAllMutation.mutate("latest")}
                  disabled={payAllMutation.isPending || !payMethod}
                >
                  Pay Latest
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setShowPayOptions(false);
                  setPayMethod("");
                }}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
