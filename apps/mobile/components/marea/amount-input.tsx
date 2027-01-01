import { StyleSheet, TextInput, View } from "react-native";

import { fonts } from "@/constants/marea";
import {
  amountFontSize,
  amountPlaceholder,
  currencyExponent,
  currencySymbol,
  typedAmount,
} from "@/lib/format";
import { useMarea } from "./theme";
import { SYMBOL_RATIO, Txt } from "./text";

const MAX_LENGTH = 11;

/** The big number of a screen when it can be typed. */
export function AmountInput({
  value,
  onChange,
  currency,
  label,
  color,
  autoFocus,
  disabled,
}: {
  value: string;
  onChange: (value: string) => void;
  currency: string;
  label: string;
  color?: string;
  autoFocus?: boolean;
  disabled?: boolean;
}) {
  const { colors } = useMarea();
  const size = amountFontSize(value);
  const ink = color ?? colors.text;
  const decimalPlaces = currencyExponent(currency);
  return (
    <View style={styles.row}>
      <Txt
        size={size * SYMBOL_RATIO}
        weight={600}
        tracking={-0.01}
        color={ink}
        maxFontSizeMultiplier={1}
        // The symbol sits on the figure's baseline, not at the bottom of its box.
        style={{ marginRight: size * SYMBOL_RATIO * 0.3, marginBottom: size * 0.02 }}
      >
        {currencySymbol(currency) || currency}
      </Txt>
      <TextInput
        value={value}
        onChangeText={(text) => onChange(typedAmount(text, decimalPlaces).slice(0, MAX_LENGTH))}
        accessibilityLabel={label}
        accessibilityState={{ disabled: !!disabled }}
        placeholder={amountPlaceholder(decimalPlaces)}
        placeholderTextColor={ink === colors.ink ? "rgba(4,20,27,0.45)" : colors.text2}
        keyboardType={decimalPlaces > 0 ? "decimal-pad" : "number-pad"}
        editable={!disabled}
        // As large as the card allows; it does not grow with the system font.
        maxFontSizeMultiplier={1}
        autoFocus={autoFocus}
        selectionColor={ink}
        style={[
          styles.input,
          {
            color: ink,
            fontFamily: fonts[700],
            fontSize: size,
            letterSpacing: size * -0.04,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-end", height: 62, marginTop: -2 },
  input: {
    flex: 1,
    minWidth: 0,
    height: 62,
    padding: 0,
    fontVariant: ["tabular-nums"],
    includeFontPadding: false,
    outlineStyle: "solid",
    outlineWidth: 0,
  },
});
