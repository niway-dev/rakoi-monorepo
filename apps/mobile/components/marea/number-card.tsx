import { ChevronRight } from "lucide-react-native";
import type { LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";

import { amountFontSize, isLongFigure, splitAmount } from "@/lib/format";
import { Icon } from "./icon";
import { useMarea } from "./theme";
import { Money, Txt } from "./text";
import { CardWaves } from "./waves";

interface NumberCardProps {
  label: string;
  /** The number itself: `Money`, `AmountInput` or a code. */
  children: ReactNode;
  /** One or two short facts, or a fact and a `CardLink`. */
  footer: ReactNode;
  /** The number runs long, so the tide steps aside. */
  wide?: boolean;
}

/** Phones where a figure of the usual length already reaches the waves. */
export function useIsNarrowPhone(): boolean {
  return useWindowDimensions().width < 400;
}

/** The one cyan surface of a screen. It always holds the number that matters. */
export function NumberCard({ label, children, footer, wide }: NumberCardProps) {
  const { colors } = useMarea();
  const narrowPhone = useIsNarrowPhone();
  return (
    <View style={[styles.card, { backgroundColor: colors.cyan }]}>
      <CardWaves narrow={wide || narrowPhone} />
      <View style={styles.top}>
        <Txt weight={500} leading={1.3} color={colors.ink} style={styles.label}>
          {label}
        </Txt>
        {children}
      </View>
      <View style={[styles.footer, { borderTopColor: colors.cyanDeep }]}>{footer}</View>
    </View>
  );
}

/** The card with an amount of money, sized to fit. */
export function MoneyCard({
  amount,
  currency,
  maxSize = Infinity,
  ...props
}: Pick<NumberCardProps, "label" | "footer"> & {
  amount: number;
  currency: string;
  maxSize?: number;
}) {
  const { colors } = useMarea();
  const { value } = splitAmount(amount, currency);
  return (
    <NumberCard wide={isLongFigure(value)} {...props}>
      <Money
        amount={amount}
        currency={currency}
        size={Math.min(maxSize, amountFontSize(value))}
        color={colors.ink}
      />
    </NumberCard>
  );
}

export function CardFact({ children }: { children: ReactNode }) {
  const { colors } = useMarea();
  return (
    <Txt size={15} weight={500} color={colors.ink} numberOfLines={1} style={styles.fact}>
      {children}
    </Txt>
  );
}

export function CardLink({
  label,
  icon = ChevronRight,
  onPress,
  disabled,
}: {
  label: string;
  icon?: LucideIcon;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { colors } = useMarea();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.link, pressed && styles.pressed]}
    >
      <Txt size={15} weight={700} color={colors.ink} numberOfLines={1} style={styles.fact}>
        {label}
      </Txt>
      <Icon icon={icon} size={16} color={colors.ink} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 24, overflow: "hidden" },
  top: { minHeight: 120, paddingHorizontal: 20, paddingTop: 18 },
  label: { paddingBottom: 10 },
  footer: {
    marginHorizontal: 20,
    minHeight: 44,
    borderTopWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  fact: { flexShrink: 1 },
  link: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 44, flexShrink: 1 },
  pressed: { opacity: 0.6 },
});
