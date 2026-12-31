import { router } from "expo-router";
import { Bell } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { Avatar } from "@/components/marea/avatar";
import { IconButton } from "@/components/marea/buttons";
import { Fab } from "@/components/marea/fab";
import { CardFact, MoneyCard } from "@/components/marea/number-card";
import { Row, RowFigure } from "@/components/marea/row";
import { Screen, SectionHeading, TabHeader } from "@/components/marea/screen";
import { Notice, PendingScreen } from "@/components/marea/states";
import { useI18n } from "@/components/marea/i18n";
import { useMarea } from "@/components/marea/theme";
import { Caption } from "@/components/marea/text";
import { useGroups } from "@/features/expenses/hooks";
import type { GroupSummary } from "@/features/expenses/types";
import { balanceLabel, netByCurrency, netLabel } from "@/features/groups/net-summary";
import { useUnreadCount } from "@/features/notifications/hooks";
import { EntrySheet } from "@/features/wallet/entry-sheet";
import { formatAmount } from "@/lib/format";
import { groupInitials } from "@/lib/names";

function ActivityBell({ unread }: { unread: number }) {
  const { colors } = useMarea();
  const { t } = useI18n();
  return (
    <View>
      <IconButton
        icon={Bell}
        label={unread > 0 ? t.home.activityUnread(unread) : t.home.activity}
        onPress={() => router.push("/activity")}
      />
      {unread > 0 ? (
        <View
          pointerEvents="none"
          style={[styles.dot, { backgroundColor: colors.wink, borderColor: colors.page }]}
        />
      ) : null}
    </View>
  );
}

function GroupRow({ group, last }: { group: GroupSummary; last: boolean }) {
  const { colors } = useMarea();
  const { t } = useI18n();
  const { userBalance: balance } = group;
  return (
    <Row
      left={<Avatar letters={groupInitials(group.name)} />}
      title={group.name}
      right={
        balance === 0 ? (
          <Caption weight={600} color={colors.winkText}>
            {balanceLabel(0, t)}
          </Caption>
        ) : (
          <RowFigure caption={balanceLabel(balance, t)}>
            {formatAmount(Math.abs(balance), group.currencyCode)}
          </RowFigure>
        )
      }
      last={last}
      onPress={() => router.push(`/group/${group.id}`)}
    />
  );
}

export default function HomeScreen() {
  const { t } = useI18n();
  const groups = useGroups();
  const { data: unread = 0 } = useUnreadCount();
  const [adding, setAdding] = useState(false);
  const header = <TabHeader title="Rakoi" action={<ActivityBell unread={unread} />} />;

  if (!groups.data) {
    return (
      <PendingScreen
        header={header}
        error={groups.isError ? t.common.loadGroupsError : null}
        onRetry={groups.refetch}
      />
    );
  }

  const [main, ...others] = netByCurrency(groups.data);
  const { currency, net, owed, owes } = main!;
  const amount = Math.abs(net);

  return (
    <>
      <Screen
        header={header}
        onRefresh={groups.refetch}
        fab={<Fab label={t.home.fab} onPress={() => setAdding(true)} />}
      >
        <MoneyCard
          amount={amount}
          currency={currency}
          label={netLabel(net, t)}
          footer={
            <>
              <CardFact>{t.common.youAreOwed(formatAmount(owed, currency))}</CardFact>
              <CardFact>{t.common.youOwe(formatAmount(owes, currency))}</CardFact>
            </>
          }
        />
        {others
          .filter((other) => other.net !== 0)
          .map((other) => (
            <Caption key={other.currency} style={styles.other}>
              {t.home.otherCurrency(
                netLabel(other.net, t),
                formatAmount(Math.abs(other.net), other.currency),
              )}
            </Caption>
          ))}

        <SectionHeading bottom={4}>{t.home.myGroups}</SectionHeading>
        {groups.data.map((group, i) => (
          <GroupRow key={group.id} group={group} last={i === groups.data.length - 1} />
        ))}
        {groups.data.length === 0 ? (
          <Notice action={t.home.goToGroups} onAction={() => router.navigate("/groups")}>
            {t.common.emptyGroups}
          </Notice>
        ) : null}
      </Screen>

      {adding ? <EntrySheet onClose={() => setAdding(false)} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  other: { paddingTop: 10 },
  dot: {
    position: "absolute",
    top: 10,
    right: 10,
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 2,
  },
});
