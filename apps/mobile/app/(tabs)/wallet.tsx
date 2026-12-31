import { CURRENCIES, LEDGER_ENTRY_TYPE } from "@rakoi/domain/constants";
import { Plus } from "lucide-react-native";
import { useState } from "react";

import { SmallButton } from "@/components/marea/buttons";
import { FormError } from "@/components/marea/field";
import { CardFact, NumberCard } from "@/components/marea/number-card";
import { Row } from "@/components/marea/row";
import { Screen, SectionHeading, TabHeader } from "@/components/marea/screen";
import { Notice, PendingScreen } from "@/components/marea/states";
import { Figure, Money } from "@/components/marea/text";
import { EntrySheet } from "@/features/wallet/entry-sheet";
import { useConfirmEntry, useWalletDashboard } from "@/features/wallet/hooks";
import { dueLabel, monthKey, monthName, relativeDay } from "@/lib/dates";
import { errorMessage } from "@/lib/error-message";
import { amountFontSize, formatAmount, formatNet, splitAmount } from "@/lib/format";

export default function WalletScreen() {
  const dashboard = useWalletDashboard(monthKey());
  const confirmEntry = useConfirmEntry();
  const [adding, setAdding] = useState(false);
  const header = <TabHeader title="Billetera" />;

  if (!dashboard.data) {
    return (
      <PendingScreen
        header={header}
        error={
          dashboard.isError ? errorMessage(dashboard.error, "No pudimos traer tu billetera.") : null
        }
        onRetry={dashboard.refetch}
      />
    );
  }

  const { totalIn, totalOut, netBalance, pendingBills, recentEntries } = dashboard.data;
  const left = Math.abs(netBalance);

  return (
    <>
      <Screen header={header} onRefresh={dashboard.refetch}>
        <NumberCard
          label={`${netBalance < 0 ? "Te pasaste" : "Te queda"} en ${monthName()}`}
          footer={
            <>
              <CardFact>{`Entró ${formatAmount(totalIn, CURRENCIES.PEN)}`}</CardFact>
              <CardFact>{`Salió ${formatAmount(totalOut, CURRENCIES.PEN)}`}</CardFact>
            </>
          }
        >
          <Money
            amount={left}
            currency={CURRENCIES.PEN}
            size={amountFontSize(splitAmount(left, CURRENCIES.PEN).value)}
          />
        </NumberCard>

        {pendingBills.length > 0 ? (
          <>
            <SectionHeading>Por pagar</SectionHeading>
            {confirmEntry.isError ? (
              <FormError>
                {errorMessage(confirmEntry.error, "No pudimos marcarlo como pagado.")}
              </FormError>
            ) : null}
            {pendingBills.map((bill, i) => {
              const { entryId } = bill;
              return (
                <Row
                  key={bill.billEntryId}
                  title={`${bill.name}, ${formatAmount(bill.amount, bill.currency)}`}
                  caption={dueLabel(bill.dueDate)}
                  right={
                    entryId ? (
                      <SmallButton
                        label="Ya pagué"
                        accessibilityLabel={`Ya pagué ${bill.name}`}
                        loading={confirmEntry.isPending && confirmEntry.variables === entryId}
                        disabled={confirmEntry.isPending}
                        onPress={() => confirmEntry.mutate(entryId)}
                      />
                    ) : null
                  }
                  last={i === pendingBills.length - 1}
                />
              );
            })}
          </>
        ) : null}

        <SectionHeading
          action={
            <SmallButton
              icon={Plus}
              accessibilityLabel="Agregar movimiento"
              onPress={() => setAdding(true)}
            />
          }
        >
          Movimientos
        </SectionHeading>
        {recentEntries.map((entry, i) => (
          <Row
            key={entry.id}
            minHeight={62}
            title={entry.description}
            caption={relativeDay(entry.date)}
            right={
              <Figure>
                {formatNet(
                  entry.type === LEDGER_ENTRY_TYPE.INCOME ? entry.amount : -entry.amount,
                  entry.currency,
                )}
              </Figure>
            }
            last={i === recentEntries.length - 1}
          />
        ))}
        {recentEntries.length === 0 ? (
          <Notice>Anota lo que entra y lo que sale para saber cuánto te queda.</Notice>
        ) : null}
      </Screen>
      {adding ? <EntrySheet onClose={() => setAdding(false)} /> : null}
    </>
  );
}
