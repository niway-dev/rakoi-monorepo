import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { Avatar } from "@/components/marea/avatar";
import { useI18n } from "@/components/marea/i18n";
import { useMarea } from "@/components/marea/theme";
import { Caption, Txt } from "@/components/marea/text";
import { timeAgo } from "@/lib/dates";
import { initials } from "@/lib/names";
import type { FeedItem } from "./feed";

/** One event: who, what, when, and an answer if it waits for one. */
export function FeedRow({
  item,
  actions,
  last,
  onPress,
}: {
  item: FeedItem;
  actions?: ReactNode;
  last?: boolean;
  onPress: () => void;
}) {
  const { colors } = useMarea();
  const { locale, t } = useI18n();
  return (
    <View style={!last && { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle }}>
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <Avatar letters={initials(item.who)} />
        <View style={styles.main}>
          <Txt weight={item.unread ? 600 : 500}>{item.title}</Txt>
          {item.detail ? <Caption>{item.detail}</Caption> : null}
        </View>
        <View style={styles.when}>
          <Caption>{timeAgo(item.createdAt, locale)}</Caption>
          {item.unread ? (
            <View
              accessible
              accessibilityLabel={t.activity.unread}
              style={[styles.dot, { backgroundColor: colors.winkText }]}
            />
          ) : null}
        </View>
      </Pressable>
      {actions ? <View style={styles.actions}>{actions}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-start", gap: 14, paddingVertical: 16 },
  main: { flex: 1, minWidth: 0 },
  when: { flexDirection: "row", alignItems: "center", gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingLeft: 54, paddingBottom: 16 },
  pressed: { opacity: 0.6 },
});
