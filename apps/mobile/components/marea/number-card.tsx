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

/** A further figure on the card, such as the balance in another currency. */
export interface MoneyFigure {
  label: string;
  amount: number;
  currency: string;
}

/** The card with an amount of money, sized to fit. `more` stacks other currencies below. */
export function MoneyCard({
  amount,
  currency,
  maxSize = Infinity,
  more = [],
  ...props
}: Pick<NumberCardProps, "label" | "footer"> & {
  amount: number;
  currency: string;
  maxSize?: number;
  more?: MoneyFigure[];
}) {
  const { colors } = useMarea();
  const { value } = splitAmount(amount, currency);
  const wide =
    isLongFigure(value) || more.some((f) => isLongFigure(splitAmount(f.amount, f.currency).value));
  return (
    <NumberCard wide={wide} {...props}>
      <Money
        amount={amount}
        currency={currency}
        size={Math.min(maxSize, amountFontSize(value))}
        color={colors.ink}
      />
      {more.map((figure) => {
        const otherValue = splitAmount(figure.amount, figure.currency).value;
        return (
          <View key={`${figure.currency}-${figure.amount}`} style={styles.more}>
            {figure.label ? (
              <Txt weight={500} leading={1.3} color={colors.ink} style={styles.moreLabel}>
                {figure.label}
              </Txt>
            ) : null}
            <Money
              amount={figure.amount}
              currency={figure.currency}
              size={Math.min(maxSize, amountFontSize(otherValue), 44)}
              color={colors.ink}
            />
          </View>
        );
      })}
    </NumberCard>
  );
}

export function CardFact({ children }: { children: ReactNode }) {
  const { colors } = useMarea();
  return (
    <Txt size={15} weight={500} color={colors.ink} numberOfLines={2} style={styles.fact}>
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
    paddingVertical: 6,
  },
  fact: { flexShrink: 1, flexGrow: 1, minWidth: 0 },
  link: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 44, flexShrink: 0 },
  pressed: { opacity: 0.6 },
  more: { paddingTop: 12 },
  moreLabel: { paddingBottom: 2 },
});
