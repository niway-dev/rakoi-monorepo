import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { Avatar } from "@/components/marea/avatar";
import { SmallButton } from "@/components/marea/buttons";
import { useI18n } from "@/components/marea/i18n";
import { CardFact, MoneyCard } from "@/components/marea/number-card";
import { Row } from "@/components/marea/row";
import { PageTitle, Screen, SectionHeading, StackHeader } from "@/components/marea/screen";
import { PendingScreen } from "@/components/marea/states";
import { useMarea } from "@/components/marea/theme";
import { Figure, Txt } from "@/components/marea/text";
import {
  debtLabel,
  payableForDebt,
  paymentsSentence,
  pendingForDebt,
} from "@/features/expenses/expense-view";
import { useGroupBalances, useGroupDetail } from "@/features/expenses/hooks";
import { SettleSheet } from "@/features/expenses/settle-sheet";
import type { SimplifiedDebt } from "@/features/expenses/types";
import { balanceLabel, netLabel } from "@/features/groups/net-summary";
import { errorMessage } from "@/lib/error-message";
import { formatAmount, formatNet } from "@/lib/format";
import { initials, shortNames } from "@/lib/names";

export default function BalancesScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const { colors } = useMarea();
  const { t } = useI18n();
  const detail = useGroupDetail(groupId);
  const balances = useGroupBalances(groupId);
  const [settling, setSettling] = useState<SimplifiedDebt | null>(null);
  const refresh = () => Promise.all([detail.refetch(), balances.refetch()]);

  if (!detail.data || !balances.data) {
    const error = detail.error ?? balances.error;
    return (
      <PendingScreen
        header={<StackHeader />}
        error={error ? errorMessage(error, t.balances.loadError, t) : null}
        onRetry={refresh}
      />
    );
  }

  const { group, members, currentMemberId } = detail.data;
  const { memberBreakdown, simplifiedDebts, settlements } = balances.data;
  const currency = group.currencyCode;
  const names = shortNames(members, currentMemberId, t);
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
        <PageTitle subtitle={group.name}>{t.balances.title}</PageTitle>
        <MoneyCard
          amount={amount}
          currency={currency}
          label={balance === 0 ? netLabel(0, t) : balanceLabel(balance, t)}
          footer={
            <>
              <CardFact>{t.balances.paid(formatAmount(me?.totalPaid ?? 0, currency))}</CardFact>
              <CardFact>{t.balances.share(formatAmount(me?.totalOwed ?? 0, currency))}</CardFact>
            </>
          }
        />

        <SectionHeading>{t.balances.whoPaysWhom}</SectionHeading>
        {simplifiedDebts.map((debt, i) => {
          const pending = pendingForDebt(debt, settlements, currency);
          const payable = payableForDebt(debt, settlements, currency);
          const isMine =
            debt.fromMemberId === currentMemberId || debt.toMemberId === currentMemberId;
          // Payments are confirmed in Actividad, by whoever receives them.
          const toConfirm = pending > 0 && debt.toMemberId === currentMemberId;
          return (
            <Row
              key={`${debt.fromMemberId}-${debt.toMemberId}`}
              left={<Avatar letters={initials(debt.fromName)} />}
              title={debtLabel(debt, names, currentMemberId, t)}
              caption={pending > 0 ? t.balances.pending(formatAmount(pending, currency)) : null}
              right={
                <>
                  <Figure>{formatAmount(debt.amount, currency)}</Figure>
                  {toConfirm ? (
                    <SmallButton
                      label={t.balances.review}
                      accessibilityLabel={t.balances.reviewLabel(
                        debtLabel(debt, names, currentMemberId, t),
                      )}
                      onPress={() => router.push("/activity")}
                    />
                  ) : null}
                  {isMine && !toConfirm && payable > 0 ? (
                    <SmallButton
                      label={t.balances.register}
                      accessibilityLabel={t.balances.registerLabel(
                        debtLabel(debt, names, currentMemberId, t),
                      )}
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
            {paymentsSentence(0, t)}
          </Txt>
        ) : null}

        <SectionHeading>{t.balances.everyone}</SectionHeading>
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
          pending={pendingForDebt(settling, settlements, currency)}
          payable={payableForDebt(settling, settlements, currency)}
          creditorIsOffline={members.some((m) => m.id === settling.toMemberId && m.isOffline)}
          names={names}
          currentMemberId={currentMemberId}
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
