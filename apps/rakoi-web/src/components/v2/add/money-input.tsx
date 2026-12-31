import { useState, type ComponentProps } from "react";
import { exponentOf, groupThousands, sanitizeAmount } from "./expense-model";

/** A text input that only ever holds an amount of its currency. */
export function MoneyInput({
  value,
  currency,
  onValueChange,
  grouped = false,
  ...props
}: Omit<ComponentProps<"input">, "value" | "onChange" | "onFocus" | "onBlur"> & {
  value: string;
  currency: string;
  onValueChange: (value: string) => void;
  /** Separate thousands while the field is not being typed in. */
  grouped?: boolean;
}) {
  const [focused, setFocused] = useState(false);

  return (
    <input
      type="text"
      inputMode={exponentOf(currency) === 0 ? "numeric" : "decimal"}
      autoComplete="off"
      {...props}
      value={grouped && !focused ? groupThousands(value) : value}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onChange={(event) => {
        const next = sanitizeAmount(event.target.value, currency);
        if (next !== null) onValueChange(next);
      }}
    />
  );
}
