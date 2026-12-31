import { router, useLocalSearchParams } from "expo-router";
import { Ellipsis, Share2, UserPlus } from "lucide-react-native";
import { useState } from "react";

import { IconButton, TextButton } from "@/components/marea/buttons";
import { useI18n } from "@/components/marea/i18n";
import { Fab } from "@/components/marea/fab";
import { People } from "@/components/marea/icon";
import { CardFact, CardLink, MoneyCard } from "@/components/marea/number-card";
import { Row, RowFigure } from "@/components/marea/row";
import { PageTitle, Screen, SectionHeading, StackHeader } from "@/components/marea/screen";
import { OptionSheet } from "@/components/marea/sheet";
import { Notice, PendingScreen } from "@/components/marea/states";
import { myShare, payerLabel } from "@/features/expenses/expense-view";
import { useGroupDetail, useGroupExpenses } from "@/features/expenses/hooks";
import { balanceLabel, netLabel } from "@/features/groups/net-summary";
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
  const [showingMore, setShowingMore] = useState(false);

  const refresh = () => Promise.all([detail.refetch(), balances.refetch()]);
  // Adding an expense while the group refetches could leave a new member out of the split.
  const refetching = detail.isFetching || balances.isFetching;

  if (!detail.data || !balances.data) {
    const error = detail.error ?? balances.error;
    return (
      <PendingScreen
        header={<StackHeader />}
        error={error ? errorMessage(error, "No pudimos abrir el grupo.", t) : null}
        onRetry={refresh}
      />
    );
  }

  const { group, members, currentMemberId } = detail.data;
  const { expenses, totalExpenses, memberBreakdown } = balances.data;
  const currency = group.currencyCode;
  const names = shortNames(members, currentMemberId, t);
  const balance = memberBreakdown.find((m) => m.memberId === currentMemberId)?.balance ?? 0;
  const amount = Math.abs(balance);

  return (
    <>
      <Screen
        header={
          <StackHeader>
            <IconButton
              icon={Share2}
              label="Compartir resumen"
              onPress={() => router.push(`/group/${groupId}/summary`)}
            />
            <IconButton icon={Ellipsis} label="Más opciones" onPress={() => setShowingMore(true)} />
          </StackHeader>
        }
        fab={
          <Fab
            label="Agregar gasto"
            disabled={refetching}
            onPress={() => router.push(`/group/${groupId}/new-expense`)}
          />
        }
        onRefresh={refresh}
      >
        <PageTitle
          subtitle={`${plural(locale, members.length, t.nouns.people)} · ${plural(locale, expenses.length, t.nouns.expenses)}`}
        >
          {group.name}
        </PageTitle>
        <MoneyCard
          amount={amount}
          currency={currency}
          label={balance === 0 ? netLabel(0) : balanceLabel(balance)}
          footer={
            <>
              <CardFact>{`Total del grupo · ${formatAmount(totalExpenses, currency)}`}</CardFact>
              <CardLink label="Cuentas" onPress={() => router.push(`/group/${groupId}/balances`)} />
            </>
          }
        />

        <SectionHeading
          top={16}
          action={
            expenses.length > 0 ? (
              <TextButton
                label="En qué se fue"
                onPress={() => router.push(`/group/${groupId}/spending`)}
              />
            ) : null
          }
        >
          Gastos
        </SectionHeading>
        {expenses.map((expense, i) => {
          const share = myShare(expense, currentMemberId);
          return (
            <Row
              key={expense.id}
              minHeight={70}
              title={expense.description}
              caption={`${payerLabel(expense, names, t)} · ${formatDay(expense.createdAt, locale)}`}
              right={
                <RowFigure
                  caption={
                    share > 0 ? `Tu parte ${splitAmount(share, currency).value}` : "No te toca"
                  }
                >
                  {formatAmount(expense.amount, currency)}
                </RowFigure>
              }
              last={i === expenses.length - 1}
              onPress={() => router.push(`/group/${groupId}/expense/${expense.id}`)}
            />
          );
        })}
        {expenses.length === 0 ? (
          members.length === 1 ? (
            <Notice action="Invitar" onAction={() => router.push(`/group/${groupId}/invite`)}>
              Todavía no hay nadie más en este grupo. Invita a los demás para repartir gastos.
            </Notice>
          ) : (
            <Notice>Todavía no hay gastos en este grupo.</Notice>
          )
        ) : null}
      </Screen>

      {showingMore ? (
        <OptionSheet
          title={group.name}
          options={[
            { value: "members", label: "Miembros", icon: People },
            { value: "invite", label: "Invitar", icon: UserPlus },
          ]}
          onSelect={(screen) => router.push(`/group/${groupId}/${screen}`)}
          onClose={() => setShowingMore(false)}
        />
      ) : null}
    </>
  );
}
