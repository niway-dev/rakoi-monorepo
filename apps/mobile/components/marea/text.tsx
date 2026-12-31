import { Text } from "react-native";
import type { TextProps } from "react-native";

import { fonts } from "@/constants/marea";
import type { FontWeight } from "@/constants/marea";
import { splitAmount } from "@/lib/format";
import { useMarea } from "./theme";

interface TxtProps extends TextProps {
  size?: number;
  weight?: FontWeight;
  color?: string;
  /** Line height as a multiple of the size. */
  leading?: number;
  /** Letter spacing in em. */
  tracking?: number;
}

/** Every text of the app: Geist at 16 / 1.4 unless told otherwise. */
export function Txt({
  size = 16,
  weight = 400,
  leading = 1.4,
  tracking = 0,
  color,
  style,
  ...props
}: TxtProps) {
  const { colors } = useMarea();
  return (
    <Text
      style={[
        {
          fontFamily: fonts[weight],
          fontSize: size,
          lineHeight: Math.round(size * leading),
          letterSpacing: size * tracking,
          color: color ?? colors.text,
        },
        style,
      ]}
      {...props}
    />
  );
}

/** Small secondary line under a title or a row. */
export function Caption(props: TxtProps) {
  const { colors } = useMarea();
  return <Txt size={14} color={colors.text2} {...props} />;
}

export function Title({ size = 30, ...props }: TxtProps) {
  return (
    <Txt
      accessibilityRole="header"
      size={size}
      weight={700}
      leading={1.12}
      tracking={-0.03}
      {...props}
    />
  );
}

/** Amount inside a list, with figures that line up between rows. */
export function Figure({ style, ...props }: TxtProps) {
  return (
    <Txt
      weight={600}
      tracking={-0.01}
      numberOfLines={1}
      style={[{ fontVariant: ["tabular-nums"] }, style]}
      {...props}
    />
  );
}

export const SYMBOL_RATIO = 0.46;

/** The big number of a screen: a small currency symbol and the figure. */
export function Money({
  amount,
  currency,
  size,
  color,
}: {
  amount: number;
  currency: string;
  size: number;
  color?: string;
}) {
  const { symbol, value } = splitAmount(amount, currency);
  return (
    <Txt
      size={size}
      weight={700}
      leading={1.07}
      tracking={-0.04}
      color={color}
      numberOfLines={1}
      // Already as large as the card allows; it does not grow with the system font.
      maxFontSizeMultiplier={1}
      style={{ marginTop: -2, fontVariant: ["tabular-nums"] }}
    >
      <Text
        style={{
          fontFamily: fonts[600],
          fontSize: size * SYMBOL_RATIO,
          letterSpacing: size * SYMBOL_RATIO * -0.01,
        }}
      >
        {symbol}
        <Text style={{ letterSpacing: size * 0.035 }}>{"\u00A0"}</Text>
      </Text>
      {value}
    </Txt>
  );
}
