import * as stylex from "@stylexjs/stylex";

/** The design's text styles for money and headings. */
export const text = stylex.create({
  /** The large number of an amount card. */
  amount: {
    fontVariantNumeric: "tabular-nums",
    fontWeight: 700,
    letterSpacing: "-0.04em",
    lineHeight: 1,
    whiteSpace: "nowrap",
  },
  /** The currency sign inside `amount`. */
  amountUnit: {
    fontSize: "0.46em",
    fontWeight: 600,
    letterSpacing: "-0.01em",
    marginInlineEnd: "0.3em",
  },
  /** A figure in a row or a table. */
  figure: {
    fontSize: 16,
    fontVariantNumeric: "tabular-nums",
    fontWeight: 600,
    letterSpacing: "-0.01em",
    lineHeight: 1.4,
    whiteSpace: "nowrap",
  },
  title: {
    fontWeight: 700,
    letterSpacing: "-0.03em",
    lineHeight: 1.12,
    margin: 0,
  },
});
