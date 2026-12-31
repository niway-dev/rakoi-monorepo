import { router } from "expo-router";
import { BottomTabBarHeightContext } from "expo-router/js-tabs";
import { ArrowLeft, X } from "lucide-react-native";
import type { ReactNode } from "react";
import { useContext, useState } from "react";
import {
  KeyboardAvoidingView,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useSession } from "@/lib/auth-client";
import { initials } from "@/lib/names";
import { Avatar } from "./avatar";
import { IconButton } from "./buttons";
import { useMarea } from "./theme";
import { Caption, Title, Txt } from "./text";

/** A deep link can open a screen with nothing behind it. */
export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

/** `close` is for tasks you can abandon, the arrow for places you visit. */
export function StackHeader({
  title,
  close,
  children,
}: {
  title?: string;
  close?: boolean;
  /** Icon buttons on the right. */
  children?: ReactNode;
}) {
  const { top } = useSafeAreaInsets();
  return (
    <View style={[styles.header, styles.stackHeader, { paddingTop: top, minHeight: top + 44 }]}>
      <IconButton
        icon={close ? X : ArrowLeft}
        label={close ? "Cerrar" : "Volver"}
        onPress={goBack}
      />
      <Txt accessibilityRole="header" weight={600} numberOfLines={1} style={styles.headerTitle}>
        {title}
      </Txt>
      {children}
    </View>
  );
}

export function TabHeader({ title }: { title: string }) {
  const { top } = useSafeAreaInsets();
  const { data: session } = useSession();
  return (
    <View style={[styles.header, styles.tabHeader, { paddingTop: top, minHeight: top + 44 }]}>
      <Title size={22}>{title}</Title>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Tu perfil"
        onPress={() => router.push("/profile")}
        style={({ pressed }) => [styles.profile, pressed && styles.pressed]}
      >
        <Avatar letters={initials(session?.user.name ?? "")} />
      </Pressable>
    </View>
  );
}

/** The title a screen opens with, and one line that places it. */
export function PageTitle({
  children,
  subtitle,
  gap = 16,
}: {
  children: ReactNode;
  subtitle?: string;
  /** Space below, before the content. */
  gap?: number;
}) {
  return (
    <View style={{ paddingTop: 4, paddingBottom: gap }}>
      <Title>{children}</Title>
      {subtitle ? <Caption style={styles.subtitle}>{subtitle}</Caption> : null}
    </View>
  );
}

export function SectionHeading({
  children,
  action,
  top = 20,
  bottom = 0,
}: {
  children: string;
  action?: ReactNode;
  top?: number;
  bottom?: number;
}) {
  return (
    <View style={[styles.heading, { paddingTop: top, marginBottom: bottom }]}>
      <Title size={20} style={styles.headingText}>
        {children}
      </Title>
      {action}
    </View>
  );
}

/** Space under the last element, clear of the gesture bar. */
export function useBottomSpace() {
  const { bottom } = useSafeAreaInsets();
  return Math.max(bottom + 8, 20);
}

/** The same when it ends on a text button, which carries air of its own. */
export function useTightBottomSpace() {
  const { bottom } = useSafeAreaInsets();
  return Math.max(bottom, 20);
}

interface ScreenProps {
  header?: ReactNode;
  /** The main action. It stays put while the content scrolls. */
  footer?: ReactNode;
  onRefresh?: () => Promise<unknown>;
  children: ReactNode;
}

export function Screen({ header, footer, onRefresh, children }: ScreenProps) {
  const { colors } = useMarea();
  const bottom = useBottomSpace();
  // The tab bar already clears the gesture bar for the screens above it.
  const inTabs = useContext(BottomTabBarHeightContext) !== undefined;
  const contentBottom = footer || inTabs ? 24 : Math.max(bottom, 24);
  const [refreshing, setRefreshing] = useState(false);

  async function refresh() {
    setRefreshing(true);
    try {
      await onRefresh?.();
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={[styles.fill, { backgroundColor: colors.page }]}
    >
      {header}
      <ScrollView
        style={styles.fill}
        contentContainerStyle={[styles.content, { paddingBottom: contentBottom }]}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refresh}
              tintColor={colors.accentText}
              colors={[colors.accentText]}
              progressBackgroundColor={colors.card}
            />
          ) : undefined
        }
      >
        {children}
      </ScrollView>
      {footer ? <View style={[styles.footer, { paddingBottom: bottom }]}>{footer}</View> : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center" },
  stackHeader: { paddingHorizontal: 12 },
  tabHeader: { paddingHorizontal: 20, justifyContent: "space-between" },
  headerTitle: { flex: 1, paddingHorizontal: 8 },
  profile: { width: 44, height: 44, alignItems: "flex-end", justifyContent: "center" },
  pressed: { opacity: 0.6 },
  subtitle: { paddingTop: 2 },
  heading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    minHeight: 44,
  },
  headingText: { flexShrink: 1 },
  content: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 8 },
  footer: { paddingHorizontal: 20, paddingTop: 12 },
});
