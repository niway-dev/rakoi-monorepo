import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { Avatar } from "@/components/marea/avatar";
import { SmallButton } from "@/components/marea/buttons";
import { CardFact, NumberCard } from "@/components/marea/number-card";
import { Row } from "@/components/marea/row";
import { PageTitle, Screen, SectionHeading, StackHeader } from "@/components/marea/screen";
import { PendingScreen } from "@/components/marea/states";
import { useMarea } from "@/components/marea/theme";
import { Figure, Money, Txt } from "@/components/marea/text";
import { debtLabel, paymentsSentence, pendingForDebt } from "@/features/expenses/expense-view";
import { useGroupBalances, useGroupDetail } from "@/features/expenses/hooks";
import { SettleSheet } from "@/features/expenses/settle-sheet";
import type { SimplifiedDebt } from "@/features/expenses/types";
import { balanceLabel, netLabel } from "@/features/groups/net-summary";
import { errorMessage } from "@/lib/error-message";
import { amountFontSize, formatAmount, formatNet, splitAmount } from "@/lib/format";
import { initials, shortNames } from "@/lib/names";

export default function BalancesScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const { colors } = useMarea();
  const detail = useGroupDetail(groupId);
  const balances = useGroupBalances(groupId);
  const [settling, setSettling] = useState<SimplifiedDebt | null>(null);
  const refresh = () => Promise.all([detail.refetch(), balances.refetch()]);

  if (!detail.data || !balances.data) {
    const error = detail.error ?? balances.error;
    return (
      <PendingScreen
        header={<StackHeader />}
        error={error ? errorMessage(error, "No pudimos traer las cuentas.") : null}
        onRetry={refresh}
      />
    );
  }

  const { group, members, currentMemberId } = detail.data;
  const { memberBreakdown, simplifiedDebts, settlements } = balances.data;
  const currency = group.currencyCode;
  const names = shortNames(members, currentMemberId);
  const me = memberBreakdown.find((m) => m.memberId === currentMemberId);
  const balance = me?.balance ?? 0;
  const amount = Math.abs(balance);
  // You first, then the rest as they come.
  const everyone = [...memberBreakdown].sort(
    (a, b) => Number(b.memberId === currentMemberId) - Number(a.memberId === currentMemberId),
  );

  return (
    <>
      <Screen header={<StackHeader />} onRefresh={refresh}>
        <PageTitle subtitle={group.name}>Cuentas</PageTitle>
        <NumberCard
          label={balance === 0 ? netLabel(0) : balanceLabel(balance)}
          footer={
            <>
              <CardFact>{`Pagaste ${formatAmount(me?.totalPaid ?? 0, currency)}`}</CardFact>
              <CardFact>{`Tu parte ${formatAmount(me?.totalOwed ?? 0, currency)}`}</CardFact>
            </>
          }
        >
          <Money
            amount={amount}
            currency={currency}
            size={amountFontSize(splitAmount(amount, currency).value)}
          />
        </NumberCard>

        <SectionHeading>Quién le paga a quién</SectionHeading>
        {simplifiedDebts.map((debt, i) => {
          const pending = pendingForDebt(debt, settlements);
          const isMine =
            debt.fromMemberId === currentMemberId || debt.toMemberId === currentMemberId;
          return (
            <Row
              key={`${debt.fromMemberId}-${debt.toMemberId}`}
              left={<Avatar letters={initials(debt.fromName)} />}
              title={debtLabel(debt, names)}
              caption={pending > 0 ? `${formatAmount(pending, currency)} por confirmar` : null}
              right={
                <>
                  <Figure>{formatAmount(debt.amount, currency)}</Figure>
                  {isMine && pending < debt.amount ? (
                    <SmallButton
                      label="Registrar"
                      accessibilityLabel={`Registrar pago: ${debtLabel(debt, names)}`}
                      onPress={() => setSettling(debt)}
                    />
                  ) : null}
                </>
              }
              last={i === simplifiedDebts.length - 1}
            />
          );
        })}
        {simplifiedDebts.length === 0 ? (
          <Txt weight={600} color={colors.winkText} style={styles.settled}>
            {paymentsSentence(0)}
          </Txt>
        ) : null}

        <SectionHeading>Cómo va cada uno</SectionHeading>
        {everyone.map((member) => (
          <View key={member.memberId} style={styles.member}>
            <Txt numberOfLines={1} style={styles.name}>
              {names[member.memberId] ?? member.displayName}
            </Txt>
            <Figure>{formatNet(member.balance, currency)}</Figure>
          </View>
        ))}
      </Screen>

      {settling ? (
        <SettleSheet
          groupId={groupId}
          debt={settling}
          pending={pendingForDebt(settling, settlements)}
          names={names}
          currency={currency}
          onClose={() => setSettling(null)}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  settled: { paddingVertical: 12 },
  member: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    minHeight: 40,
  },
  name: { flexShrink: 1 },
});
