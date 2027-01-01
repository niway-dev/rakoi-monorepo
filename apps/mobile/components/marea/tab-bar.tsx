import { House, Settings, Wallet } from "lucide-react-native";
import type { LucideIcon } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { BottomTabBarProps } from "expo-router/js-tabs";

import { useHomeTodo } from "@/features/home/hooks";
import { useUnreadCount } from "@/features/notifications/hooks";
import { plural } from "@/lib/plural";
import { Icon, People } from "./icon";
import { useI18n } from "./i18n";
import { useMarea } from "./theme";
import { Txt } from "./text";

const TABS: Record<
  string,
  { labelKey: "home" | "wallet" | "groups" | "settings"; icon: LucideIcon }
> = {
  index: { labelKey: "home", icon: House },
  wallet: { labelKey: "wallet", icon: Wallet },
  groups: { labelKey: "groups", icon: People },
  settings: { labelKey: "settings", icon: Settings },
};

export function TabBar({ state, navigation }: BottomTabBarProps) {
  const { colors } = useMarea();
  const { t } = useI18n();
  const { bottom } = useSafeAreaInsets();
  const { data: unread = 0 } = useUnreadCount();
  const { todo } = useHomeTodo();
  const pendingCount = todo.now.length;

  return (
    <View style={{ backgroundColor: colors.page }}>
      <View
        accessibilityRole="tablist"
        style={[
          styles.bar,
          { borderTopColor: colors.borderSubtle, paddingBottom: Math.max(bottom, 8) },
        ]}
      >
        {state.routes.map((route, index) => {
          const tab = TABS[route.name];
          if (!tab) return null;
          const label = t.tabs[tab.labelKey];
          const active = state.index === index;
          const color = active ? colors.accentText : colors.text2;
          const hasNews = route.name === "index" && (unread > 0 || pendingCount > 0) && !active;
          const newsLabel =
            unread > 0 ? t.tabs.unread(unread) : plural(pendingCount, t.nouns.pending);
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={hasNews ? `${label}, ${newsLabel}` : label}
              onPress={() => {
                const event = navigation.emit({
                  type: "tabPress",
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!active && !event.defaultPrevented) navigation.navigate(route.name);
              }}
              style={styles.tab}
            >
              <View>
                <Icon icon={tab.icon} size={24} color={color} />
                {hasNews ? (
                  <View
                    style={[styles.dot, { backgroundColor: colors.wink, borderColor: colors.page }]}
                  />
                ) : null}
              </View>
              <Txt size={13} leading={1.3} weight={active ? 600 : 500} color={color}>
                {label}
              </Txt>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", marginHorizontal: 20, paddingTop: 8, borderTopWidth: 1 },
  tab: { flex: 1, minHeight: 56, alignItems: "center", justifyContent: "center", gap: 4 },
  dot: {
    position: "absolute",
    top: -2,
    right: -5,
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 2,
  },
});
