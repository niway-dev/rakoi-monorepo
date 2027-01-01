import * as stylex from "@stylexjs/stylex";
import { CURRENCY_VALUES, type Currency } from "@rakoi/domain/constants";
import { useTranslations } from "@rakoi/i18n";
import { formStyles } from "./form-styles";

/** The currencies My wallet records. A group has its own. */
export function CurrencyPicker({
  id,
  currency,
  onPick,
}: {
  id: string;
  currency: Currency;
  onPick: (currency: Currency) => void;
}) {
  const t = useTranslations("addSheet");

  return (
    <div id={id} role="group" aria-label={t("currency")}>
      <p {...stylex.props(formStyles.label)}>{t("currency")}</p>
      <div {...stylex.props(formStyles.chips)}>
        {CURRENCY_VALUES.map((code) => (
          <button
            key={code}
            type="button"
            aria-pressed={code === currency}
            {...stylex.props(formStyles.chip)}
            onClick={() => onPick(code)}
          >
            {t(`currency${code}`)}
          </button>
        ))}
      </div>
    </div>
  );
}
