// apps/rakoi-web/src/components/settlements/simplified-debt-card.tsx
import { useState } from "react";
import { Card } from "@rakoi/web-ui";
import { useTranslations } from "@rakoi/i18n";
import { CardHeader } from "./card-header";
import { ConsolidationSummary } from "./consolidation-summary";
import { OptimizedPayActions } from "./pay-actions";
import { track } from "@/lib/analytics";
import type { ConsolidationEntry, SimplifiedDebt } from "@/lib/balances";
import type { PaymentRow } from "@rakoi/api-contract";
import { PAYMENT_STATUSES } from "@rakoi/domain/constants";

export type SimplifiedDebtCardProps = {
  debt: SimplifiedDebt;
  entry: ConsolidationEntry;
  currencyCode: string;
  groupId: string;
  currentMemberId: string | undefined;
  paymentsByPair: Map<string, PaymentRow[]>;
  onComponentClick: (pairId: string) => void;
};

export function SimplifiedDebtCard(props: SimplifiedDebtCardProps) {
  const t = useTranslations("settlements");
  const { debt, entry, currencyCode, groupId, currentMemberId, paymentsByPair, onComponentClick } =
    props;
  const [isExpanded, setIsExpanded] = useState(false);

  const isCurrentUserDebtor = currentMemberId === debt.fromMemberId;
  const hasPendingForCurrent =
    isCurrentUserDebtor &&
    entry.components.some((c) =>
      (paymentsByPair.get(c.pairDebt.id) ?? []).some(
        (p) => p.status === PAYMENT_STATUSES.PAYMENT_SUBMITTED,
      ),
    );

  const badge = hasPendingForCurrent
    ? t("awaitingConfirmation", { name: debt.toName })
    : undefined;

  return (
    <Card className="overflow-hidden">
      <CardHeader
        debtorId={debt.fromMemberId}
        debtorName={debt.fromName}
        creditorId={debt.toMemberId}
        creditorName={debt.toName}
        amount={debt.amount}
        currencyCode={currencyCode}
        currentMemberId={currentMemberId}
        status="pending"
        isExpanded={isExpanded}
        badgeText={badge}
        onToggle={() => {
          setIsExpanded((v) => !v);
          if (!isExpanded) track("settlements_card_expanded");
        }}
      />
      {isExpanded && (
        <div className="border-t border-border">
          <ConsolidationSummary
            entry={entry}
            currencyCode={currencyCode}
            consolidatedCreditorName={debt.toName}
            onComponentClick={(pairId) => {
              track("settlements_consolidation_link_clicked");
              onComponentClick(pairId);
            }}
          />
        </div>
      )}
      {!hasPendingForCurrent && (
        <OptimizedPayActions
          groupId={groupId}
          components={entry.components}
          totalAmount={debt.amount}
          creditorName={debt.toName}
          currencyCode={currencyCode}
          currentMemberId={currentMemberId}
          isCurrentUserDebtor={isCurrentUserDebtor}
        />
      )}
    </Card>
  );
}
