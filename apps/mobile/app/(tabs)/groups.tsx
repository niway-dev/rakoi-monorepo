import { router } from "expo-router";
import { Search, UserPlus } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { Avatar } from "@/components/marea/avatar";
import { IconButton, TextButton } from "@/components/marea/buttons";
import { Fab } from "@/components/marea/fab";
import { Field } from "@/components/marea/field";
import { Row, RowFigure } from "@/components/marea/row";
import { Screen, TabHeader } from "@/components/marea/screen";
import { Notice, PendingScreen } from "@/components/marea/states";
import { useI18n } from "@/components/marea/i18n";
import { useMarea } from "@/components/marea/theme";
import { Caption, Txt } from "@/components/marea/text";
import { useGroups } from "@/features/expenses/hooks";
import type { GroupSummary } from "@/features/expenses/types";
import { filterGroups } from "@/features/groups/filter-groups";
import { balanceLabel, netByCurrency } from "@/features/groups/net-summary";
import { formatAmount } from "@/lib/format";
import { groupInitials } from "@/lib/names";
import { plural } from "@/lib/plural";

function GroupRow({ group, last }: { group: GroupSummary; last: boolean }) {
  const { colors } = useMarea();
  const { locale, t } = useI18n();
  const { userBalance: balance } = group;
  return (
    <Row
      minHeight={74}
      left={<Avatar letters={groupInitials(group.name)} />}
      title={group.name}
      caption={plural(locale, group.memberCount, t.nouns.people)}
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
  const { colors } = useMarea();
  const groups = useGroups();
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const header = (
    <TabHeader
      title="Grupos"
      action={
        <IconButton
          icon={Search}
          label={searching ? "Cerrar búsqueda" : "Buscar grupo"}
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
        error={groups.isError ? "No pudimos traer tus grupos." : null}
        onRetry={groups.refetch}
      />
    );
  }

  const nets = netByCurrency(groups.data);
  const visible = filterGroups(groups.data, searching ? query : "");

  return (
    <Screen
      header={header}
      onRefresh={groups.refetch}
      fab={<Fab label="Crear grupo" onPress={() => router.push("/group/new")} />}
    >
      {searching ? (
        <View style={styles.search}>
          <Field
            label="Buscar grupo"
            placeholder="Nombre del grupo"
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
            <Txt color={colors.text2}>{`Te deben ${formatAmount(net.owed, net.currency)}`}</Txt>
            <Txt color={colors.text2}>{`Debes ${formatAmount(net.owes, net.currency)}`}</Txt>
          </View>
        ))}
      </View>
      {visible.map((group, i) => (
        <GroupRow key={group.id} group={group} last={i === visible.length - 1} />
      ))}
      {groups.data.length === 0 ? (
        <Notice>Aquí van tus grupos. Crea uno o únete con un código.</Notice>
      ) : null}
      {groups.data.length > 0 && visible.length === 0 ? (
        <Notice>No encontramos un grupo que se llame así.</Notice>
      ) : null}
      <View style={styles.join}>
        <TextButton
          icon={UserPlus}
          label="Unirme con código"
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
  join: { paddingTop: 8 },
});
