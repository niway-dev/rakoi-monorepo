import { useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import type { TextInputProps } from "react-native";

import { fonts } from "@/constants/marea";
import { amountPlaceholder, currencyExponent, typedAmount } from "@/lib/format";
import { useMarea } from "./theme";
import { Caption, Txt } from "./text";

interface FieldProps extends Omit<TextInputProps, "style"> {
  label: string;
  size?: number;
}

/** Text field on a line, without a box. */
export function Field({ label, size = 17, onFocus, onBlur, ...props }: FieldProps) {
  const { colors } = useMarea();
  const [focused, setFocused] = useState(false);
  return (
    <View
      style={[
        styles.field,
        { borderBottomColor: focused ? colors.borderAccent : colors.borderStrong },
      ]}
    >
      <Caption>{label}</Caption>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.text2}
        selectionColor={colors.borderAccent}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[styles.input, { color: colors.text, fontFamily: fonts[500], fontSize: size }]}
        {...props}
      />
    </View>
  );
}

/** Amount of one person inside a form. */
export function RowAmountInput({
  value,
  onChange,
  label,
  currency,
  prefix,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  currency: string;
  prefix?: string;
}) {
  const { colors } = useMarea();
  const decimalPlaces = currencyExponent(currency);
  return (
    <View style={[styles.amount, { borderBottomColor: colors.borderStrong }]}>
      {prefix ? <Txt color={colors.text2}>{prefix}</Txt> : null}
      <TextInput
        value={value}
        onChangeText={(text) => onChange(typedAmount(text, decimalPlaces))}
        accessibilityLabel={label}
        placeholder={amountPlaceholder(decimalPlaces)}
        placeholderTextColor={colors.text2}
        selectionColor={colors.borderAccent}
        keyboardType={decimalPlaces > 0 ? "decimal-pad" : "number-pad"}
        style={[styles.input, styles.amountInput, { color: colors.text }]}
      />
    </View>
  );
}

/** What went wrong, next to the button that failed. */
export function FormError({ children }: { children?: string | null }) {
  const { colors } = useMarea();
  if (!children) return null;
  return (
    <Txt
      size={14}
      color={colors.danger}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={styles.error}
    >
      {children}
    </Txt>
  );
}

const styles = StyleSheet.create({
  field: { gap: 2, borderBottomWidth: 1 },
  input: { minHeight: 44, padding: 0, outlineStyle: "solid", outlineWidth: 0 },
  amount: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    width: 104,
    borderBottomWidth: 1,
  },
  amountInput: {
    flex: 1,
    minWidth: 0,
    textAlign: "right",
    fontFamily: fonts[400],
    fontSize: 16,
    fontVariant: ["tabular-nums"],
  },
  error: { paddingBottom: 12 },
});
