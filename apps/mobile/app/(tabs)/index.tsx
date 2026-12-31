import { router } from "expo-router";
import { KeyRound, Plus, Users } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet } from "react-native";

import { Avatar } from "@/components/marea/avatar";
import { SmallButton } from "@/components/marea/buttons";
import { CardFact, NumberCard } from "@/components/marea/number-card";
import { Row, RowFigure } from "@/components/marea/row";
import { Screen, SectionHeading, TabHeader } from "@/components/marea/screen";
import { OptionSheet } from "@/components/marea/sheet";
import { Notice, PendingScreen } from "@/components/marea/states";
import { useMarea } from "@/components/marea/theme";
import { Caption, Money } from "@/components/marea/text";
import { useGroups } from "@/features/expenses/hooks";
import type { GroupSummary } from "@/features/expenses/types";
import { balanceLabel, netByCurrency, netLabel } from "@/features/groups/net-summary";
import { amountFontSize, formatAmount, splitAmount } from "@/lib/format";
import { groupInitials } from "@/lib/names";

function GroupRow({ group, last }: { group: GroupSummary; last: boolean }) {
  const { colors } = useMarea();
  const { userBalance: balance } = group;
  return (
    <Row
      left={<Avatar letters={groupInitials(group.name)} />}
      title={group.name}
      right={
        balance === 0 ? (
          <Caption weight={600} color={colors.winkText}>
            {balanceLabel(0)}
          </Caption>
        ) : (
          <RowFigure caption={balanceLabel(balance)}>
            {formatAmount(Math.abs(balance), group.currencyCode)}
          </RowFigure>
        )
      }
      last={last}
      onPress={() => router.push(`/group/${group.id}`)}
    />
  );
}

export default function GroupsScreen() {
  const groups = useGroups();
  const [adding, setAdding] = useState(false);
  const header = <TabHeader title="Rakoi" />;

  if (!groups.data) {
    return (
      <PendingScreen
        header={header}
        error={groups.isError ? "No pudimos traer tus grupos." : null}
        onRetry={groups.refetch}
      />
    );
  }

  const [main, ...others] = netByCurrency(groups.data);
  const { currency, net, owed, owes } = main!;
  const amount = Math.abs(net);

  return (
    <>
      <Screen header={header} onRefresh={groups.refetch}>
        <NumberCard
          label={netLabel(net)}
          footer={
            <>
              <CardFact>{`Te deben ${formatAmount(owed, currency)}`}</CardFact>
              <CardFact>{`Debes ${formatAmount(owes, currency)}`}</CardFact>
            </>
          }
        >
          <Money
            amount={amount}
            currency={currency}
            size={amountFontSize(splitAmount(amount, currency).value)}
          />
        </NumberCard>
        {others
          .filter((other) => other.net !== 0)
          .map((other) => (
            <Caption key={other.currency} style={styles.other}>
              {`${netLabel(other.net)} en otra moneda: ${formatAmount(Math.abs(other.net), other.currency)}`}
            </Caption>
          ))}

        <SectionHeading
          bottom={4}
          action={
            <SmallButton
              icon={Plus}
              accessibilityLabel="Nuevo grupo"
              onPress={() => setAdding(true)}
            />
          }
        >
          Mis grupos
        </SectionHeading>
        {groups.data.map((group, i) => (
          <GroupRow key={group.id} group={group} last={i === groups.data.length - 1} />
        ))}
        {groups.data.length === 0 ? (
          <Notice action="Crear grupo" onAction={() => router.push("/group/new")}>
            Aquí van tus grupos. Crea uno o únete con un código.
          </Notice>
        ) : null}
      </Screen>

      {adding ? (
        <OptionSheet
          title="Agregar un grupo"
          options={[
            { value: "/group/new", label: "Crear grupo", icon: Users },
            { value: "/join", label: "Unirme con un código", icon: KeyRound },
          ]}
          onSelect={(path) => router.push(path)}
          onClose={() => setAdding(false)}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({ other: { paddingTop: 10 } });
