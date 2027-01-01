import { StyleSheet, View } from "react-native";

import { useMarea } from "./theme";
import { Caption, Figure, Txt } from "./text";

/** A name, an amount and how much of the total it is. */
export function BarRow({
  name,
  caption,
  amount,
  ratio,
  highlight,
}: {
  name: string;
  caption?: string;
  amount: string;
  /** From 0 to 1. */
  ratio: number;
  /** The one bar in cyan. */
  highlight?: boolean;
}) {
  const { colors } = useMarea();
  return (
    <View style={styles.row}>
      <View style={styles.line}>
        <Txt weight={highlight ? 600 : 500} numberOfLines={1} style={styles.name}>
          {name}
        </Txt>
        <Caption numberOfLines={1} style={styles.caption}>
          {caption}
        </Caption>
        <Figure>{amount}</Figure>
      </View>
      <View style={[styles.bar, { backgroundColor: colors.secondary }]}>
        <View
          style={[
            styles.bar,
            {
              width: `${Math.min(1, Math.max(0, ratio)) * 100}%`,
              backgroundColor: highlight ? colors.cyan : colors.borderStrong,
            },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 68, justifyContent: "center", gap: 8 },
  line: { flexDirection: "row", alignItems: "baseline", gap: 8 },
  name: { flexShrink: 1 },
  caption: { flexGrow: 1, flexShrink: 1 },
  bar: { height: 6, borderRadius: 3 },
});
