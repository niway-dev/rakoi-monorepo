import type { ReactNode } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { SmallButton } from "./buttons";
import { useI18n } from "./i18n";
import { Screen } from "./screen";
import { useMarea } from "./theme";
import { Txt } from "./text";

export function Loading() {
  const { colors } = useMarea();
  const { t } = useI18n();
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.accentText} accessibilityLabel={t.common.loading} />
    </View>
  );
}

/** What happened, or that there is nothing yet, and what to do about it. */
export function Notice({
  children,
  action,
  onAction,
}: {
  children: string;
  action?: string;
  onAction?: () => void;
}) {
  const { colors } = useMarea();
  return (
    <View style={styles.notice}>
      <Txt color={colors.text2} style={styles.text}>
        {children}
      </Txt>
      {action && onAction ? <SmallButton label={action} onPress={onAction} /> : null}
    </View>
  );
}

/** A screen while its data is on the way, or when it did not arrive. */
export function PendingScreen({
  header,
  error,
  onRetry,
}: {
  header: ReactNode;
  /** Message to show; without one the screen is still loading. */
  error?: string | null;
  onRetry?: () => void;
}) {
  const { t } = useI18n();
  return (
    <Screen header={header}>
      {error ? (
        <View style={styles.center}>
          <Notice action={onRetry ? t.common.retry : undefined} onAction={onRetry}>
            {error}
          </Notice>
        </View>
      ) : (
        <Loading />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flexGrow: 1, minHeight: 120, justifyContent: "center" },
  notice: { alignItems: "center", gap: 12, paddingVertical: 24 },
  text: { textAlign: "center", maxWidth: 300 },
});
