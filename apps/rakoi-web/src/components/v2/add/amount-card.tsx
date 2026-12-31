import type { ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { ChevronRight } from "lucide-react";
import { brand } from "@rakoi/web-ui/lib/rakoi.stylex";
import { text } from "@rakoi/web-ui/lib/rakoi-text.stylex";
import { splitShellMoney } from "../shell/money";
import { amountEms, formatAmountInput } from "./expense-model";
import { MoneyInput } from "./money-input";

const styles = stylex.create({
  card: {
    backgroundColor: brand.cyan,
    borderRadius: 24,
    color: brand.ink,
    flexShrink: 0,
    overflow: "hidden",
    position: "relative",
  },
  wave: {
    insetInlineEnd: 0,
    pointerEvents: "none",
    position: "absolute",
    top: 0,
  },
  figure: {
    containerType: "inline-size",
    paddingBlockStart: 18,
    paddingInline: 20,
    position: "relative",
  },
  question: {
    display: "block",
    fontSize: 16,
    fontWeight: 500,
    lineHeight: 1.3,
    paddingBlockEnd: 6,
  },
  amountRow: {
    alignItems: "baseline",
    display: "flex",
    minHeight: 68,
  },
  // Large while it fits; a long amount shrinks instead of scrolling away.
  amountSize: (ems: number) => ({ fontSize: `min(58px, calc(100cqi / ${ems}))` }),
  amount: {
    backgroundColor: "transparent",
    borderStyle: "none",
    color: "inherit",
    flexGrow: 1,
    fontFamily: "inherit",
    fontSize: "inherit",
    minWidth: 0,
    outlineColor: brand.ink,
    outlineStyle: { default: "none", ":focus-visible": "solid" },
    outlineWidth: 2,
    padding: 0,
    width: "100%",
    "::placeholder": {
      color: brand.ink,
      opacity: 0.45,
    },
  },
  footer: {
    borderTopColor: brand.cyanDeep,
    borderTopStyle: "solid",
    borderTopWidth: 1,
    columnGap: 16,
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "space-between",
    marginInline: 20,
    position: "relative",
  },
  button: {
    alignItems: "center",
    backgroundColor: "transparent",
    borderStyle: "none",
    color: "inherit",
    cursor: "pointer",
    display: "inline-flex",
    fontFamily: "inherit",
    fontSize: 15,
    fontWeight: 700,
    gap: 4,
    minHeight: 44,
    outlineColor: brand.ink,
    padding: 0,
  },
  end: {
    marginInlineStart: "auto",
  },
});

const WAVES = Array.from({ length: 7 }, (_, index) => index * 9);
/** The one wave the board draws in the accent color. */
const WINK_WAVE = 3;

type AmountCardProps = {
  question: string;
  amount: string;
  currency: string;
  onAmountChange: (amount: string) => void;
  testId: string;
  /** The choices under the figure, as `CardButton`s. */
  children: ReactNode;
};

/** The big cyan figure the sheet asks for. */
export function AmountCard({
  question,
  amount,
  currency,
  onAmountChange,
  testId,
  children,
}: AmountCardProps) {
  const symbol = splitShellMoney(0, currency).currency;

  return (
    <div {...stylex.props(styles.card)}>
      <svg
        aria-hidden="true"
        fill="none"
        width="132"
        height="121"
        viewBox="0 0 132 121"
        {...stylex.props(styles.wave)}
      >
        {WAVES.map((shift, index) => (
          <path
            key={shift}
            d={`M${86.5 + shift} -3.6C${85.2 + shift} 41.1 ${76 + shift} 52 ${48.2 + shift} 62.9S${10 + shift} 84.7 ${-0.6 + shift} 124.6`}
            stroke={index === WINK_WAVE ? brand.wink : brand.cyanDeep}
            strokeWidth={2}
          />
        ))}
      </svg>
      <div {...stylex.props(styles.figure)}>
        <label {...stylex.props(styles.question)} htmlFor="expense-amount">
          {question}
        </label>
        <div
          {...stylex.props(
            text.amount,
            styles.amountRow,
            styles.amountSize(amountEms(amount, symbol)),
          )}
        >
          <span {...stylex.props(text.amountUnit)}>{symbol}</span>
          <MoneyInput
            id="expense-amount"
            data-testid={testId}
            grouped
            currency={currency}
            value={amount}
            placeholder={formatAmountInput(0, currency)}
            onValueChange={onAmountChange}
            {...stylex.props(text.amount, styles.amount)}
          />
        </div>
      </div>
      <div {...stylex.props(styles.footer)}>{children}</div>
    </div>
  );
}

/** One of the card's choices. It opens its options under the card. */
export function CardButton({
  label,
  name,
  expanded,
  controls,
  onClick,
  disabled,
  end,
}: {
  label: string;
  /** The accessible name, when the label alone does not say what it is. */
  name?: string;
  expanded: boolean;
  controls: string;
  onClick: () => void;
  disabled?: boolean;
  /** Sits at the far end of the card. */
  end?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={name}
      aria-expanded={expanded}
      aria-controls={controls}
      {...stylex.props(styles.button, end && styles.end)}
      onClick={onClick}
    >
      {label}
      <ChevronRight size={16} aria-hidden="true" />
    </button>
  );
}
