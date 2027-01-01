import * as stylex from "@stylexjs/stylex";
import { useTranslations } from "@rakoi/i18n";
import { SegmentedControl } from "../primitives/segmented-control";
import type { Repeat, RepeatBlock } from "./add-model";
import { formStyles } from "./form-styles";
import type { AddSheetKey } from "./keys";

const LABELS = {
  none: "repeatNone",
  weekly: "repeatWeekly",
  monthly: "repeatMonthly",
} as const satisfies Record<Repeat, AddSheetKey>;

const REASONS = {
  income: "noRepeatIncome",
  notAdmin: "noRepeatAdmin",
  severalPayers: "noRepeatPayers",
} as const satisfies Record<RepeatBlock, AddSheetKey>;

type RepeatFieldProps = {
  /** The choice in force, not the one that was blocked. */
  value: Repeat;
  options: readonly Repeat[];
  block: RepeatBlock | null;
  onChange: (repeat: Repeat) => void;
  /** Asked for a monthly one. */
  monthDay: { value: number; last: number; onChange: (day: number) => void } | null;
};

export function RepeatField({ value, options, block, onChange, monthDay }: RepeatFieldProps) {
  const t = useTranslations("addSheet");

  return (
    <div>
      <p {...stylex.props(formStyles.label)}>{t("repeats")}</p>
      <SegmentedControl
        wide
        label={t("repeats")}
        value={value}
        onValueChange={onChange}
        options={options.map((option) => ({
          value: option,
          label: t(LABELS[option]),
          disabled: !!block && option !== "none",
        }))}
      />
      {block && <p {...stylex.props(formStyles.note)}>{t(REASONS[block])}</p>}
      {monthDay && (
        <label {...stylex.props(formStyles.choice)}>
          <span {...stylex.props(formStyles.muted)}>{t("monthDay")}</span>
          <select
            value={monthDay.value}
            {...stylex.props(formStyles.select)}
            onChange={(event) => monthDay.onChange(Number(event.target.value))}
          >
            {Array.from({ length: monthDay.last }, (_, index) => index + 1).map((day) => (
              <option key={day} value={day}>
                {day}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}
