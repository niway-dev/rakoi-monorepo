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
    minHeight: 126,
    paddingBlockStart: 18,
    paddingInline: 20,
    position: "relative",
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
    fontSize: "clamp(40px, 12vw, 64px)",
    margin: 0,
  },
  footer: {
    alignItems: "center",
    borderTopColor: brand.cyanDeep,
    borderTopStyle: "solid",
    borderTopWidth: 1,
    columnGap: 16,
    display: "flex",
    flexWrap: "wrap",
    fontSize: 15,
    fontWeight: 500,
    justifyContent: "space-between",
    marginInline: 20,
    minHeight: 44,
    position: "relative",
  },
});

const WAVES = Array.from({ length: 9 }, (_, index) => 210 + index * 12);
/** The one wave the board draws in the accent color. */
const WINK_WAVE = 270;

export type AmountCardProps = {
  label: string;
  /** Already formatted, without the currency: "365.00". */
  amount: string;
  currency: string;
  footerStart?: ReactNode;
  footerEnd?: ReactNode;
};

/** The cyan card with the one figure a screen is about. */
export function AmountCard({ label, amount, currency, footerStart, footerEnd }: AmountCardProps) {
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
        <p id={labelId} {...stylex.props(styles.label)}>
          {label}
        </p>
        <p {...stylex.props(text.amount, styles.amount)}>
          <span {...stylex.props(text.amountUnit)}>{currency}</span>
          {amount}
        </p>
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
