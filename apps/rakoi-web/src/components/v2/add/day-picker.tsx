import * as stylex from "@stylexjs/stylex";
import { formStyles } from "./form-styles";

/**
 * The browser's own date field. It is left to hold what is being typed, so an
 * unfinished or emptied date keeps the last whole one.
 */
export function DayPicker({
  id,
  label,
  day,
  onChange,
}: {
  id: string;
  label: string;
  day: string;
  onChange: (day: string) => void;
}) {
  return (
    <label id={id} {...stylex.props(formStyles.field)}>
      <span {...stylex.props(formStyles.label)}>{label}</span>
      <input
        type="date"
        defaultValue={day}
        {...stylex.props(formStyles.textInput)}
        onChange={(event) => event.target.value && onChange(event.target.value)}
      />
    </label>
  );
}
