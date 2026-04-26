// apps/rakoi-web/src/components/settlements/pair-debt-card.tsx
import { useState, forwardRef } from "react";
import { Card } from "@rakoi/web-ui";
import { CardHeader } from "./card-header";
import { Chain } from "./chain";
import { PaymentHistory } from "./payment-history";
import { PayActions } from "./pay-actions";
import type { PairDebt, ChainRow } from "@/lib/balances";
import type { PaymentRow } from "@/server-functions/get-group-balances";
import { PAYMENT_STATUSES } from "@rakoi/domain/constants";

export type PairDebtCardProps = {
  pair: PairDebt;
  rows: ChainRow[];
  payments: PaymentRow[];
  currencyCode: string;
  groupId: string;
  currentMemberId: string | undefined;
  paidAmount?: number;
};

export const PairDebtCard = forwardRef<HTMLDivElement, PairDebtCardProps>(
  function PairDebtCard(props, ref) {
    const { pair, rows, payments, currencyCode, groupId, currentMemberId, paidAmount = 0 } = props;
    const [isExpanded, setIsExpanded] = useState(false);

    const remaining = Math.max(0, pair.netAmount - paidAmount);
    const status: "pending" | "partial" | "settled" =
      remaining === 0 ? "settled" : paidAmount > 0 ? "partial" : "pending";

    const hasPendingForCurrent =
      currentMemberId === pair.debtorId &&
      payments.some((p) => p.status === PAYMENT_STATUSES.PAYMENT_SUBMITTED);
    const badge = hasPendingForCurrent
      ? `⏳ Awaiting confirmation from ${pair.creditorName}`
      : undefined;

    return (
      <Card ref={ref} data-pair-id={pair.id} className="overflow-hidden">
        <CardHeader
          debtorId={pair.debtorId}
          debtorName={pair.debtorName}
          creditorId={pair.creditorId}
          creditorName={pair.creditorName}
          amount={pair.netAmount}
          remainingAmount={status === "partial" ? remaining : undefined}
          currencyCode={currencyCode}
          currentMemberId={currentMemberId}
          status={status}
          isExpanded={isExpanded}
          badgeText={badge}
          onToggle={() => setIsExpanded((v) => !v)}
        />
        {isExpanded && (
          <div className="border-t border-border">
            <Chain pair={pair} rows={rows} currencyCode={currencyCode} />
            {payments.length > 0 && (
              <PaymentHistory payments={payments} currencyCode={currencyCode} />
            )}
          </div>
        )}
        {!hasPendingForCurrent && (
          <PayActions
            groupId={groupId}
            debtorId={pair.debtorId}
            debtorName={pair.debtorName}
            creditorId={pair.creditorId}
            creditorName={pair.creditorName}
            amount={remaining}
            currencyCode={currencyCode}
            currentMemberId={currentMemberId}
            isSettled={status === "settled"}
          />
        )}
      </Card>
    );
  },
);
