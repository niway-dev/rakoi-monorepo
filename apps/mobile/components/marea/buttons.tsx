import type { LucideIcon } from "lucide-react-native";
import { ActivityIndicator, Pressable, StyleSheet } from "react-native";
import type { StyleProp, ViewStyle } from "react-native";

import { Icon } from "./icon";
import { useMarea } from "./theme";
import { Txt } from "./text";

interface PressProps {
  onPress: () => void;
  disabled?: boolean;
}

/**
 * The main action of a screen. `quiet` is for screens that already have a cyan
 * card, so the number stays the only strong colour.
 */
export function Cta({
  label,
  icon,
  quiet,
  loading,
  disabled,
  onPress,
}: PressProps & { label: string; icon?: LucideIcon; quiet?: boolean; loading?: boolean }) {
  const { colors } = useMarea();
  const ink = quiet ? colors.accentText : colors.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.cta,
        quiet
          ? {
              backgroundColor: colors.accentQuiet,
              borderWidth: 1,
              borderColor: colors.borderSubtle,
            }
          : { backgroundColor: colors.cyan },
        pressed && { backgroundColor: quiet ? colors.pressed : colors.cyanDeep },
        disabled && styles.disabled,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={ink} />
      ) : (
        <>
          {icon ? <Icon icon={icon} color={ink} /> : null}
          <Txt size={17} weight={600} color={ink}>
            {label}
          </Txt>
        </>
      )}
    </Pressable>
  );
}

/** Small action inside a row or next to a heading. Without a label it is square. */
export function SmallButton({
  label,
  icon,
  accessibilityLabel,
  loading,
  disabled,
  onPress,
}: PressProps & {
  label?: string;
  icon?: LucideIcon;
  accessibilityLabel?: string;
  loading?: boolean;
}) {
  const { colors } = useMarea();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.small,
        label ? styles.smallWide : styles.square,
        { backgroundColor: pressed ? colors.pressed : colors.accentQuiet },
        disabled && styles.disabled,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={colors.accentText} />
      ) : (
        <>
          {icon ? <Icon icon={icon} size={16} color={colors.accentText} /> : null}
          {label ? (
            <Txt size={14} weight={600} color={colors.accentText}>
              {label}
            </Txt>
          ) : null}
        </>
      )}
    </Pressable>
  );
}

export function IconButton({
  icon,
  label,
  color,
  disabled,
  onPress,
}: PressProps & { icon: LucideIcon; label: string; color?: string }) {
  const { colors } = useMarea();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.square, pressed && styles.pressed]}
    >
      <Icon icon={icon} color={color ?? colors.text} />
    </Pressable>
  );
}

export function TextButton({
  label,
  accessibilityLabel,
  icon,
  color,
  loading,
  disabled,
  onPress,
  style,
}: PressProps & {
  label: string;
  accessibilityLabel?: string;
  icon?: LucideIcon;
  color?: string;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useMarea();
  const ink = color ?? colors.accentText;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.text,
        (pressed || disabled || loading) && styles.pressed,
        style,
      ]}
    >
      {icon ? <Icon icon={icon} color={ink} /> : null}
      <Txt size={15} weight={600} color={ink}>
        {label}
      </Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  cta: {
    minHeight: 56,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  small: {
    minHeight: 44,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  smallWide: { paddingHorizontal: 14, paddingVertical: 8 },
  square: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  text: {
    minHeight: 44,
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  pressed: { opacity: 0.6 },
  disabled: { opacity: 0.5 },
});
