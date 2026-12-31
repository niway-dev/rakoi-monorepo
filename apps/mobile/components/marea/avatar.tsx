import { StyleSheet, View } from "react-native";

import { useMarea } from "./theme";
import { Txt } from "./text";

/** Initials in a circle. Decorative: the name is always written next to it. */
export function Avatar({ letters }: { letters: string }) {
  const { colors } = useMarea();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.circle, { backgroundColor: colors.accentQuiet }]}
    >
      <Txt size={13} weight={600} color={colors.accentText}>
        {letters}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
});
