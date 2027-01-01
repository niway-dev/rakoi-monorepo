import { Pressable, StyleSheet, View } from "react-native";

import { useMarea } from "./theme";

/** An on/off control with a 44 pt touch target; the state reads to screen readers. */
export function Switch({
  checked,
  label,
  disabled,
  onValueChange,
}: {
  checked: boolean;
  /** Accessibility label of the control. */
  label: string;
  disabled?: boolean;
  onValueChange: (checked: boolean) => void;
}) {
  const { colors } = useMarea();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      aria-checked={checked}
      accessibilityState={{ checked, disabled: !!disabled }}
      disabled={disabled}
      onPress={() => onValueChange(!checked)}
      style={({ pressed }) => [
        styles.target,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <View style={[styles.track, { backgroundColor: checked ? colors.text : colors.secondary }]}>
        <View
          style={[
            styles.thumb,
            {
              backgroundColor: checked ? colors.page : colors.text2,
              alignSelf: checked ? "flex-end" : "flex-start",
            },
          ]}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  target: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  track: {
    width: 44,
    height: 26,
    borderRadius: 13,
    padding: 3,
    justifyContent: "center",
  },
  thumb: { width: 20, height: 20, borderRadius: 10 },
  pressed: { opacity: 0.6 },
  disabled: { opacity: 0.5 },
});
