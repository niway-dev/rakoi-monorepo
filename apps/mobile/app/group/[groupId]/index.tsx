import { router, useLocalSearchParams } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { Ellipsis, Share2 } from "lucide-react-native";
import { useState } from "react";

import { IconButton, TextButton } from "@/components/marea/buttons";
import { useI18n } from "@/components/marea/i18n";
import { Fab } from "@/components/marea/fab";
import { CardFact, CardLink, MoneyCard } from "@/components/marea/number-card";
import { Row, RowFigure } from "@/components/marea/row";
import { PageTitle, Screen, SectionHeading, StackHeader } from "@/components/marea/screen";
import { Notice, PendingScreen } from "@/components/marea/states";
import {
  expenseCurrency,
  expenseTotalsByCurrency,
  formatCurrencyAmounts,
  memberCurrencyBalances,
  myShare,
  payerLabel,
} from "@/features/expenses/expense-view";
import {
  groupKeys,
  useGroupDetail,
  useGroupExpenses,
  useRecurringConfigs,
} from "@/features/expenses/hooks";
import { FixedSection } from "@/features/groups/fixed-section";
import { balanceLabel, netLabel } from "@/features/groups/net-summary";
import { expensesShown } from "@/features/groups/recurring";
import { clearFailedConfigToggles } from "@/features/groups/recurring-toggle";
import { formatDay } from "@/lib/dates";
import { errorMessage } from "@/lib/error-message";
import { formatAmount, splitAmount } from "@/lib/format";
import { shortNames } from "@/lib/names";
import { plural } from "@/lib/plural";

export default function GroupScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const { locale, t } = useI18n();
  const detail = useGroupDetail(groupId);
  const balances = useGroupExpenses(groupId);
  // Never waited for: the screen works without the fixed expenses.
  const recurring = useRecurringConfigs(groupId);
  const qc = useQueryClient();
  const [expanded, setExpanded] = useState(false);

  const refresh = () => {
    clearFailedConfigToggles(qc, groupKeys.recurring(groupId));
    return Promise.all([detail.refetch(), balances.refetch(), recurring.refetch()]);
  };
  // Adding an expense while the group refetches could leave a new member out of the split.
  const refetching = detail.isFetching || balances.isFetching;

  if (!detail.data || !balances.data) {
    const error = detail.error ?? balances.error;
    return (
      <PendingScreen
        header={<StackHeader />}
        error={error ? errorMessage(error, t.group.openError, t) : null}
        onRetry={refresh}
      />
    );
  }

  const { group, members, currentMemberId } = detail.data;
  const { expenses, totalExpenses } = balances.data;
  const currency = group.currencyCode;
  const names = shortNames(members, currentMemberId, t);
  const ownBalances = memberCurrencyBalances(balances.data, currentMemberId, currency);
  const primaryBalance = ownBalances[0]!;
  const otherBalances = ownBalances.slice(1);
  const totalLabel = formatCurrencyAmounts(
    expenseTotalsByCurrency(group.totalExpensesByCurrency, currency, totalExpenses),
  );
  const balanceLabelOf = (amount: number) =>
    amount === 0 ? netLabel(0, t) : balanceLabel(amount, t);
  const list = expensesShown({ expenses, fixed: recurring.data?.length, expanded });

  return (
    <Screen
      header={
        <StackHeader>
          <IconButton
            icon={Share2}
            label={t.group.shareSummary}
            onPress={() => router.push(`/group/${groupId}/summary`)}
          />
          <IconButton
            icon={Ellipsis}
            label={t.groupSettings.title}
            onPress={() => router.push(`/group/${groupId}/settings`)}
          />
        </StackHeader>
      }
      fab={
        <Fab
          label={t.common.addExpense}
          disabled={refetching}
          onPress={() => router.push(`/group/${groupId}/new-expense`)}
        />
      }
      onRefresh={refresh}
    >
      <PageTitle
        subtitle={`${plural(members.length, t.nouns.people)} · ${plural(expenses.length, t.nouns.expenses)}`}
      >
        {group.name}
      </PageTitle>
      <MoneyCard
        amount={Math.abs(primaryBalance.amountMinor)}
        currency={primaryBalance.currency}
        label={balanceLabelOf(primaryBalance.amountMinor)}
        more={otherBalances.map((balance) => ({
          label: balanceLabelOf(balance.amountMinor),
          amount: Math.abs(balance.amountMinor),
          currency: balance.currency,
        }))}
        footer={
          <>
            <CardFact>{t.group.total(totalLabel)}</CardFact>
            <CardLink
              label={t.group.accounts}
              onPress={() => router.push(`/group/${groupId}/balances`)}
            />
          </>
        }
      />

      <SectionHeading
        top={16}
        action={
          list.action === "seeAll" ? (
            <TextButton label={t.group.seeAll(expenses.length)} onPress={() => setExpanded(true)} />
          ) : list.action === "whereItWent" ? (
            <TextButton
              label={t.group.whereItWent}
              onPress={() => router.push(`/group/${groupId}/spending`)}
            />
          ) : null
        }
      >
        {t.group.expenses}
      </SectionHeading>
      {list.rows.map((expense, i) => {
        const share = myShare(expense, currentMemberId);
        const rowCurrency = expenseCurrency(expense, currency);
        return (
          <Row
            key={expense.id}
            minHeight={70}
            title={expense.description}
            caption={`${payerLabel(expense, names, t)} · ${formatDay(expense.createdAt, locale)}`}
            right={
              <RowFigure
                caption={
                  share > 0
                    ? t.group.yourShare(splitAmount(share, rowCurrency).value)
                    : t.group.notYourShare
                }
              >
                {formatAmount(expense.amount, rowCurrency)}
              </RowFigure>
            }
            last={i === list.rows.length - 1}
            onPress={() => router.push(`/group/${groupId}/expense/${expense.id}`)}
          />
        );
      })}
      {expenses.length === 0 ? (
        members.length === 1 ? (
          <Notice action={t.group.invite} onAction={() => router.push(`/group/${groupId}/invite`)}>
            {t.group.noMembers}
          </Notice>
        ) : (
          <Notice>{t.group.noExpenses}</Notice>
        )
      ) : null}
      <FixedSection
        groupId={groupId}
        query={recurring}
        members={members}
        currentMemberId={currentMemberId}
        currency={currency}
      />
    </Screen>
  );
}
