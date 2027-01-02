import { router } from "expo-router";
import { Check, ChevronDown, ChevronUp, Search, UserPlus } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { Avatar } from "@/components/marea/avatar";
import { IconButton, TextButton } from "@/components/marea/buttons";
import { Fab } from "@/components/marea/fab";
import { Field } from "@/components/marea/field";
import { Icon } from "@/components/marea/icon";
import { Row, RowFigure } from "@/components/marea/row";
import { Screen, TabHeader } from "@/components/marea/screen";
import { Notice, PendingScreen } from "@/components/marea/states";
import { useI18n } from "@/components/marea/i18n";
import { useMarea } from "@/components/marea/theme";
import { Caption, Txt } from "@/components/marea/text";
import { useGroups } from "@/features/expenses/hooks";
import type { GroupSummary } from "@/features/expenses/types";
import { balanceLabel, groupBalanceLines, netByCurrency } from "@/features/groups/net-summary";
import { groupSections, isSettled } from "@/features/groups/settled-groups";
import { formatAmount } from "@/lib/format";
import { groupInitials } from "@/lib/names";
import { plural } from "@/lib/plural";

function GroupRow({ group, last }: { group: GroupSummary; last: boolean }) {
  const { colors } = useMarea();
  const { t } = useI18n();
  return (
    <Row
      minHeight={74}
      left={<Avatar letters={groupInitials(group.name)} />}
      title={group.name}
      caption={plural(group.memberCount, t.nouns.people)}
      right={
        isSettled(group) ? (
          <Caption weight={600} color={colors.winkText}>
            {balanceLabel(0, t)}
          </Caption>
        ) : (
          <View style={styles.balances}>
            {groupBalanceLines(group).map((balance) => (
              <RowFigure key={balance.currency} caption={balanceLabel(balance.amountMinor, t)}>
                {formatAmount(Math.abs(balance.amountMinor), balance.currency)}
              </RowFigure>
            ))}
          </View>
        )
      }
      last={last}
      onPress={() => router.push(`/group/${group.id}`)}
    />
  );
}

/** Heads the settled groups. Without `onPress` the list under it cannot be closed. */
function SettledHeading({
  count,
  open,
  divided,
  onPress,
}: {
  count: number;
  open: boolean;
  /** Draws the line that parts it from the active groups above. */
  divided: boolean;
  onPress?: () => void;
}) {
  const { colors } = useMarea();
  const { t } = useI18n();
  const style = [
    styles.settled,
    divided && { borderTopWidth: 1, borderTopColor: colors.borderSubtle },
  ];
  const content = (
    <>
      <View style={styles.settledMark}>
        <Icon icon={Check} size={22} color={colors.winkText} />
      </View>
      <Txt
        accessibilityRole={onPress ? undefined : "header"}
        weight={600}
        style={styles.settledTitle}
      >
        {t.groups.settled}
      </Txt>
      <Txt weight={500} color={colors.text2}>
        {count}
      </Txt>
    </>
  );
  if (!onPress) return <View style={style}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t.groups.settled}, ${count}`}
      accessibilityState={{ expanded: open }}
      aria-expanded={open}
      onPress={onPress}
      style={({ pressed }) => [style, pressed && styles.pressed]}
    >
      {content}
      <Icon icon={open ? ChevronUp : ChevronDown} color={colors.text2} />
    </Pressable>
  );
}

export default function GroupsScreen() {
  const { colors } = useMarea();
  const { t } = useI18n();
  const groups = useGroups();
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const [settledOpen, setSettledOpen] = useState(false);
  const header = (
    <TabHeader
      title={t.groups.title}
      action={
        <IconButton
          icon={Search}
          label={searching ? t.groups.closeSearch : t.groups.search}
          onPress={() => {
            setSearching((open) => !open);
            setQuery("");
          }}
        />
      }
    />
  );

  if (!groups.data) {
    return (
      <PendingScreen
        header={header}
        error={groups.isError ? t.common.loadGroupsError : null}
        onRetry={groups.refetch}
      />
    );
  }

  const nets = netByCurrency(groups.data);
  const { active, settled, open, canToggle } = groupSections({
    groups: groups.data,
    query: searching ? query : "",
    chosenOpen: settledOpen,
  });

  return (
    <Screen
      header={header}
      onRefresh={groups.refetch}
      fab={<Fab label={t.groups.create} onPress={() => router.push("/group/new")} />}
    >
      {searching ? (
        <View style={styles.search}>
          <Field
            label={t.groups.search}
            placeholder={t.groups.searchPlaceholder}
            value={query}
            onChangeText={setQuery}
            autoFocus
            autoCorrect={false}
            returnKeyType="search"
          />
        </View>
      ) : null}
      <View style={styles.totals}>
        {nets.map((net) => (
          <View key={net.currency} style={styles.totalsLine}>
            <Txt color={colors.text2}>
              {t.common.youAreOwed(formatAmount(net.owed, net.currency))}
            </Txt>
            <Txt color={colors.text2}>{t.common.youOwe(formatAmount(net.owes, net.currency))}</Txt>
          </View>
        ))}
      </View>
      {active.map((group, i) => (
        <GroupRow key={group.id} group={group} last={i === active.length - 1} />
      ))}
      {settled.length > 0 ? (
        <>
          <SettledHeading
            count={settled.length}
            open={open}
            divided={active.length > 0}
            onPress={canToggle ? () => setSettledOpen(!open) : undefined}
          />
          {open
            ? settled.map((group, i) => (
                <GroupRow key={group.id} group={group} last={i === settled.length - 1} />
              ))
            : null}
        </>
      ) : null}
      {groups.data.length === 0 ? <Notice>{t.common.emptyGroups}</Notice> : null}
      {groups.data.length > 0 && active.length + settled.length === 0 ? (
        <Notice>{t.groups.noResults}</Notice>
      ) : null}
      <View style={styles.join}>
        <TextButton
          icon={UserPlus}
          label={t.groups.joinWithCode}
          onPress={() => router.push("/join")}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  search: { paddingBottom: 12 },
  totals: { gap: 2, paddingBottom: 8 },
  totalsLine: { flexDirection: "row", flexWrap: "wrap", gap: 20 },
  balances: { alignItems: "flex-end", gap: 2 },
  join: { paddingTop: 8 },
  settled: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: 14 },
  settledMark: { width: 40, alignItems: "center" },
  settledTitle: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.6 },
});
