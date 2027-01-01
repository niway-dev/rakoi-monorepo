import { useId, type ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { brand } from "@rakoi/web-ui/lib/rakoi.stylex";
import { text } from "@rakoi/web-ui/lib/rakoi-text.stylex";
import { typography } from "@rakoi/web-ui/lib/tokens.stylex";

const styles = stylex.create({
  root: {
    backgroundColor: brand.cyan,
    borderRadius: 24,
    color: brand.ink,
    fontFamily: typography.fontSans,
    lineHeight: 1.4,
    overflow: "hidden",
    position: "relative",
  },
  wave: {
    height: 127,
    insetInlineEnd: 0,
    pointerEvents: "none",
    position: "absolute",
    top: 0,
    width: "min(300px, 36%)",
  },
  body: {
    columnGap: 40,
    containerType: "inline-size",
    display: "flex",
    flexWrap: "wrap",
    minHeight: 126,
    // Clear of the footer's line when the figures stack past the minimum.
    paddingBlockEnd: 12,
    paddingBlockStart: 18,
    paddingInline: 20,
    position: "relative",
    rowGap: 14,
  },
  label: {
    fontSize: 16,
    fontWeight: 500,
    lineHeight: 1.3,
    margin: 0,
    paddingBlockEnd: 10,
  },
  amount: {
    display: "block",
    margin: 0,
  },
  // As large as the board's figure while it fits; a long amount shrinks instead
  // of being cut off by the card.
  amountSize: (ems: number) => ({ fontSize: `min(64px, calc(100cqi / ${ems}))` }),
  footer: {
    alignItems: "center",
    borderTopColor: brand.cyanDeep,
    borderTopStyle: "solid",
    borderTopWidth: 1,
    columnGap: 12,
    display: "flex",
    flexWrap: "wrap",
    fontSize: 15,
    fontWeight: 500,
    justifyContent: "space-between",
    marginInline: 20,
    minHeight: 44,
    paddingBlock: 6,
    position: "relative",
  },
});

const WAVES = Array.from({ length: 9 }, (_, index) => 210 + index * 12);
/** The one wave the board draws in the accent color. */
const WINK_WAVE = 270;

export type AmountFigure = {
  label: string;
  /** Already formatted, without the currency: "365.00". */
  amount: string;
  currency: string;
};

export type AmountCardProps = AmountFigure & {
  /** Further figures, e.g. the balance in another currency. */
  more?: ReadonlyArray<AmountFigure>;
  footerStart?: ReactNode;
  footerEnd?: ReactNode;
};

/** Roughly how wide a figure is, counted in its own font size. */
const widthInEms = ({ amount, currency }: AmountFigure) =>
  0.55 * amount.length + 0.4 * currency.length + 0.2;

/** The cyan card with the one figure a screen is about. */
export function AmountCard({
  label,
  amount,
  currency,
  more = [],
  footerStart,
  footerEnd,
}: AmountCardProps) {
  const labelId = useId();
  const hasFooter = footerStart != null || footerEnd != null;

  return (
    <div role="group" aria-labelledby={labelId} {...stylex.props(styles.root)}>
      <svg
        aria-hidden="true"
        fill="none"
        viewBox="0 0 300 127"
        preserveAspectRatio="none"
        {...stylex.props(styles.wave)}
      >
        {WAVES.map((x) => (
          <path
            key={x}
            d={`M${x} -3.8C${x - 3} 43.2 ${x - 24} 54.6 ${x - 87} 66.0S${x - 174} 88.9 ${x - 198} 130.8`}
            stroke={x === WINK_WAVE ? brand.wink : brand.cyanDeep}
            strokeWidth={2}
          />
        ))}
      </svg>
      <div {...stylex.props(styles.body)}>
        {[{ label, amount, currency }, ...more].map((figure, index) => (
          // Two currencies can share a symbol, and the figures never reorder.
          <div key={`${index}-${figure.currency}`}>
            <p id={index === 0 ? labelId : undefined} {...stylex.props(styles.label)}>
              {figure.label}
            </p>
            <p {...stylex.props(text.amount, styles.amount, styles.amountSize(widthInEms(figure)))}>
              <span {...stylex.props(text.amountUnit)}>{figure.currency}</span>
              {figure.amount}
            </p>
          </div>
        ))}
      </div>
      {hasFooter && (
        <div {...stylex.props(styles.footer)}>
          <span>{footerStart}</span>
          <span>{footerEnd}</span>
        </div>
      )}
    </div>
  );
}
