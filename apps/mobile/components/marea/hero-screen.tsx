import type { ReactNode } from "react";
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTightBottomSpace } from "./screen";
import { useMarea } from "./theme";
import { PageWaves } from "./waves";

/** Opens on the tide with a big title, and what to do sits at the bottom. */
export function HeroScreen({
  header,
  hero,
  wavesHeight,
  children,
}: {
  /** What sits at the top of the tide: the logo or a close button. */
  header: ReactNode;
  hero: ReactNode;
  wavesHeight?: number;
  children: ReactNode;
}) {
  const { colors } = useMarea();
  const { top } = useSafeAreaInsets();
  const bottom = useTightBottomSpace();
  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={[styles.fill, { backgroundColor: colors.page }]}
    >
      <ScrollView
        style={styles.fill}
        contentContainerStyle={styles.grow}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.tide, { paddingTop: top }]}>
          <PageWaves height={wavesHeight} />
          {header}
          <View style={styles.hero}>{hero}</View>
        </View>
        <View style={[styles.content, { paddingBottom: bottom }]}>{children}</View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  grow: { flexGrow: 1 },
  tide: { flexGrow: 1, overflow: "hidden", justifyContent: "space-between" },
  hero: { paddingHorizontal: 20, paddingTop: 24 },
  content: { paddingHorizontal: 20, paddingTop: 20 },
});
