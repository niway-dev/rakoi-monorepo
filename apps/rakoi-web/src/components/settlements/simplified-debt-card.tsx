// apps/rakoi-web/src/components/settlements/simplified-debt-card.tsx
import { useState } from "react";
import { Card } from "@rakoi/web-ui";
import { CardHeader } from "./card-header";
import { ConsolidationSummary } from "./consolidation-summary";
import { OptimizedPayActions } from "./pay-actions";
import { track } from "@/lib/analytics";
import type { ConsolidationEntry, SimplifiedDebt } from "@/lib/balances";

export type SimplifiedDebtCardProps = {
  debt: SimplifiedDebt;
  entry: ConsolidationEntry;
  currencyCode: string;
  groupId: string;
  currentMemberId: string | undefined;
  onComponentClick: (pairId: string) => void;
};

export function SimplifiedDebtCard(props: SimplifiedDebtCardProps) {
  const { debt, entry, currencyCode, groupId, currentMemberId, onComponentClick } = props;
  const [isExpanded, setIsExpanded] = useState(false);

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
      <OptimizedPayActions
        groupId={groupId}
        components={entry.components}
        totalAmount={debt.amount}
        creditorName={debt.toName}
        currencyCode={currencyCode}
        currentMemberId={currentMemberId}
        isCurrentUserDebtor={currentMemberId === debt.fromMemberId}
      />
    </Card>
  );
}
