import { ChevronRight } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { Icon } from "./icon";
import { useMarea } from "./theme";
import { Caption, Figure, Txt } from "./text";

interface RowProps {
  left?: ReactNode;
  title: string;
  caption?: string | null;
  /** Caption colour when the row is in a state of its own, such as paid or skipped. */
  captionColor?: string;
  /** Figure, button or icon at the end of the row. */
  right?: ReactNode;
  onPress?: () => void;
  /** Makes only the text pressable, for a row whose `right` has a control of its own. */
  titleAction?: { label: string; onPress: () => void };
  disabled?: boolean;
  /** The last row of a list has no line under it. */
  last?: boolean;
  minHeight?: number;
}

export function Row({
  left,
  title,
  caption,
  captionColor,
  right,
  onPress,
  titleAction,
  disabled,
  last,
  minHeight = 72,
}: RowProps) {
  const { colors } = useMarea();
  const style = [
    styles.row,
    { minHeight },
    !last && { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
  ];
  const heading = (
    <Txt weight={500} numberOfLines={2} style={titleAction ? styles.actionTitle : undefined}>
      {title}
    </Txt>
  );
  const text = (
    <>
      {titleAction ? (
        <View style={styles.titleLine}>
          {heading}
          <Icon icon={ChevronRight} size={16} color={colors.text2} />
        </View>
      ) : (
        heading
      )}
      {caption ? (
        <Caption numberOfLines={2} {...(captionColor ? { color: captionColor } : {})}>
          {caption}
        </Caption>
      ) : null}
    </>
  );
  const content = (
    <>
      {left}
      {titleAction ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={titleAction.label}
          accessibilityHint={caption ?? undefined}
          disabled={disabled}
          onPress={titleAction.onPress}
          style={({ pressed }) => [styles.main, styles.titleTarget, pressed && styles.pressed]}
        >
          {text}
        </Pressable>
      ) : (
        <View style={styles.main}>{text}</View>
      )}
      {right}
    </>
  );
  if (!onPress) return <View style={style}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [style, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

/** Amount at the end of a row, with what it means under it. */
export function RowFigure({ children, caption }: { children: string; caption?: string }) {
  return (
    <View style={styles.figure}>
      <Figure>{children}</Figure>
      {caption ? <Caption>{caption}</Caption> : null}
    </View>
  );
}

/** A setting: what it is on the left and its value on the right. */
export function ValueRow({
  left,
  label,
  value,
  strong,
  after,
  onPress,
  disabled,
  last,
  minHeight = 56,
}: {
  left?: ReactNode;
  label: string;
  value?: string;
  /** Which side carries the weight: the value (a form) or the label (settings). */
  strong: "label" | "value";
  after?: ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  last?: boolean;
  minHeight?: number;
}) {
  const { colors } = useMarea();
  const onLabel = strong === "label";
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={value ? `${label}: ${value}` : label}
      accessibilityState={{ disabled: !onPress || !!disabled }}
      disabled={!onPress || disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { minHeight, gap: left ? 14 : 8 },
        !last && { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
        pressed && styles.pressed,
      ]}
    >
      {left}
      <Txt
        weight={onLabel ? 500 : 400}
        color={onLabel ? undefined : colors.text2}
        style={styles.main}
      >
        {label}
      </Txt>
      {value ? (
        <Txt
          weight={onLabel ? 400 : 600}
          color={onLabel ? colors.text2 : undefined}
          numberOfLines={1}
          style={styles.value}
        >
          {value}
        </Txt>
      ) : null}
      {after}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 14 },
  main: { flex: 1, minWidth: 0 },
  titleTarget: { alignSelf: "stretch", justifyContent: "center" },
  titleLine: { flexDirection: "row", alignItems: "center", gap: 4 },
  actionTitle: { flexShrink: 1 },
  figure: { alignItems: "flex-end" },
  value: { flexShrink: 1 },
  pressed: { opacity: 0.6 },
});
