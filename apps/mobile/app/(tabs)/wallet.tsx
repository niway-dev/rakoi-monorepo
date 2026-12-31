import { CURRENCIES, LEDGER_ENTRY_TYPE } from "@rakoi/domain/constants";
import { useState } from "react";

import { SmallButton } from "@/components/marea/buttons";
import { useI18n } from "@/components/marea/i18n";
import { Fab } from "@/components/marea/fab";
import { FormError } from "@/components/marea/field";
import { CardFact, MoneyCard } from "@/components/marea/number-card";
import { Row } from "@/components/marea/row";
import { Screen, SectionHeading, TabHeader } from "@/components/marea/screen";
import { Notice, PendingScreen } from "@/components/marea/states";
import { Figure } from "@/components/marea/text";
import { EntrySheet } from "@/features/wallet/entry-sheet";
import { useConfirmEntry, useWalletDashboard } from "@/features/wallet/hooks";
import { dueLabel, monthKey, monthName, relativeDay } from "@/lib/dates";
import { errorMessage } from "@/lib/error-message";
import { formatAmount, formatNet } from "@/lib/format";

export default function WalletScreen() {
  const { locale, t } = useI18n();
  const dashboard = useWalletDashboard(monthKey());
  const confirmEntry = useConfirmEntry();
  const [adding, setAdding] = useState(false);
  const header = <TabHeader title="Billetera" />;

  if (!dashboard.data) {
    return (
      <PendingScreen
        header={header}
        error={
          dashboard.isError
            ? errorMessage(dashboard.error, "No pudimos traer tu billetera.", t)
            : null
        }
        onRetry={dashboard.refetch}
      />
    );
  }

  const { totalIn, totalOut, netBalance, pendingBills, recentEntries } = dashboard.data;
  const left = Math.abs(netBalance);

  return (
    <>
      <Screen
        header={header}
        onRefresh={dashboard.refetch}
        fab={<Fab label="Agregar gasto" onPress={() => setAdding(true)} />}
      >
        <MoneyCard
          amount={left}
          currency={CURRENCIES.PEN}
          label={`${netBalance < 0 ? "Te pasaste" : "Te queda"} en ${monthName(locale)}`}
          footer={
            <>
              <CardFact>{`Entró ${formatAmount(totalIn, CURRENCIES.PEN)}`}</CardFact>
              <CardFact>{`Salió ${formatAmount(totalOut, CURRENCIES.PEN)}`}</CardFact>
            </>
          }
        />

        {pendingBills.length > 0 ? (
          <>
            <SectionHeading>Por pagar</SectionHeading>
            {confirmEntry.isError ? (
              <FormError>
                {errorMessage(confirmEntry.error, "No pudimos marcarlo como pagado.", t)}
              </FormError>
            ) : null}
            {pendingBills.map((bill, i) => {
              const { entryId } = bill;
              return (
                <Row
                  key={bill.billEntryId}
                  title={`${bill.name}, ${formatAmount(bill.amount, bill.currency)}`}
                  caption={dueLabel(bill.dueDate, locale)}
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

        <SectionHeading>Movimientos</SectionHeading>
        {recentEntries.map((entry, i) => (
          <Row
            key={entry.id}
            minHeight={62}
            title={entry.description}
            caption={relativeDay(entry.date, locale)}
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
