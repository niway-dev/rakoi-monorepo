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
  debtsByCurrency,
  formatCurrencyAmounts,
  memberCurrencyBalances,
  memberPaidAndShare,
  payableForDebt,
  paymentsSentence,
  pendingForDebt,
} from "@/features/expenses/expense-view";
import type { DebtInCurrency } from "@/features/expenses/expense-view";
import { useGroupBalances, useGroupDetail } from "@/features/expenses/hooks";
import { SettleSheet } from "@/features/expenses/settle-sheet";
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
  const [settling, setSettling] = useState<DebtInCurrency | null>(null);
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
  const { memberBreakdown, settlements } = balances.data;
  const currency = group.currencyCode;
  const names = shortNames(members, currentMemberId, t);
  const totals = memberPaidAndShare(balances.data, currentMemberId, currency);
  const paidLabel = formatCurrencyAmounts(
    totals.map((entry) => ({ currency: entry.currency, amountMinor: entry.paid })),
  );
  const shareLabel = formatCurrencyAmounts(
    totals.map((entry) => ({ currency: entry.currency, amountMinor: entry.share })),
  );
  const ownBalances = memberCurrencyBalances(balances.data, currentMemberId, currency);
  const primaryBalance = ownBalances[0]!;
  const otherBalances = ownBalances.slice(1);
  const debts = debtsByCurrency(balances.data, currency);
  const labelOf = (amount: number) => (amount === 0 ? netLabel(0, t) : balanceLabel(amount, t));
  // You first, then the rest as they come.
  const everyone = [...memberBreakdown].sort(
    (a, b) => Number(b.memberId === currentMemberId) - Number(a.memberId === currentMemberId),
  );

  return (
    <>
      <Screen header={<StackHeader />} onRefresh={refresh}>
        <PageTitle subtitle={group.name}>{t.balances.title}</PageTitle>
        <MoneyCard
          amount={Math.abs(primaryBalance.amountMinor)}
          currency={primaryBalance.currency}
          label={labelOf(primaryBalance.amountMinor)}
          more={otherBalances.map((balance) => ({
            label: labelOf(balance.amountMinor),
            amount: Math.abs(balance.amountMinor),
            currency: balance.currency,
          }))}
          footer={
            <>
              <CardFact>{t.balances.paid(paidLabel)}</CardFact>
              <CardFact>{t.balances.share(shareLabel)}</CardFact>
            </>
          }
        />

        <SectionHeading>{t.balances.whoPaysWhom}</SectionHeading>
        {debts.map((debt, i) => {
          const pending = pendingForDebt(debt, settlements, debt.currency, currency);
          const payable = payableForDebt(debt, settlements, debt.currency, currency);
          const isMine =
            debt.fromMemberId === currentMemberId || debt.toMemberId === currentMemberId;
          // Payments are confirmed in Actividad, by whoever receives them.
          const toConfirm = pending > 0 && debt.toMemberId === currentMemberId;
          return (
            <Row
              key={`${debt.fromMemberId}-${debt.toMemberId}-${debt.currency}`}
              left={<Avatar letters={initials(debt.fromName)} />}
              title={debtLabel(debt, names, currentMemberId, t)}
              caption={
                pending > 0 ? t.balances.pending(formatAmount(pending, debt.currency)) : null
              }
              right={
                <>
                  <Figure>{formatAmount(debt.amount, debt.currency)}</Figure>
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
              last={i === debts.length - 1}
            />
          );
        })}
        {debts.length === 0 ? (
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
            <View style={styles.memberFigures}>
              {memberCurrencyBalances(balances.data, member.memberId, currency).map((balance) => (
                <Figure key={balance.currency}>
                  {formatNet(balance.amountMinor, balance.currency)}
                </Figure>
              ))}
            </View>
          </View>
        ))}
      </Screen>

      {settling ? (
        <SettleSheet
          groupId={groupId}
          debt={settling}
          pending={pendingForDebt(settling, settlements, settling.currency, currency)}
          payable={payableForDebt(settling, settlements, settling.currency, currency)}
          creditorIsOffline={members.some((m) => m.id === settling.toMemberId && m.isOffline)}
          names={names}
          currentMemberId={currentMemberId}
          currency={settling.currency}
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
  memberFigures: { alignItems: "flex-end", gap: 2 },
});
