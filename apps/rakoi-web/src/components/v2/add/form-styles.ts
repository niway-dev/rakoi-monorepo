import * as stylex from "@stylexjs/stylex";
import { brand } from "@rakoi/web-ui/lib/rakoi.stylex";
import { colors, typography } from "@rakoi/web-ui/lib/tokens.stylex";

/** Shared by the parts of the add sheet. */
export const formStyles = stylex.create({
  label: {
    color: colors.mutedForeground,
    fontSize: 14,
    margin: 0,
    paddingBlock: "18px 8px",
  },
  note: {
    color: colors.mutedForeground,
    fontSize: 14,
    margin: 0,
    paddingBlock: 8,
  },
  error: {
    color: colors.destructive,
    fontSize: 14,
    margin: 0,
  },
  textButton: {
    alignItems: "center",
    alignSelf: "flex-start",
    color: brand.textAccent,
    display: "inline-flex",
    fontSize: 15,
    fontWeight: 600,
    gap: 6,
    height: "auto",
    minHeight: 44,
    paddingInline: 0,
  },
  chips: {
    display: "flex",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    backgroundColor: {
      default: colors.secondary,
      ':is([aria-pressed="true"])': colors.foreground,
    },
    borderRadius: 12,
    borderStyle: "none",
    color: {
      default: colors.foreground,
      ':is([aria-pressed="true"])': colors.background,
    },
    cursor: { default: "pointer", ":disabled": "default" },
    fontFamily: typography.fontSans,
    fontSize: 15,
    fontWeight: 600,
    minHeight: 44,
    overflowWrap: "anywhere",
    paddingInline: 16,
  },
  chipsBelow: {
    paddingBlockStart: 8,
  },
  list: {
    listStyleType: "none",
    margin: 0,
    padding: 0,
  },
  row: {
    alignItems: "center",
    columnGap: 14,
    display: "flex",
    minHeight: 46,
  },
  name: {
    flexBasis: 0,
    flexGrow: 1,
    fontWeight: 500,
    minWidth: 0,
    overflowWrap: "anywhere",
  },
  muted: {
    color: colors.mutedForeground,
  },
  input: {
    backgroundColor: "transparent",
    borderBlockEndColor: brand.borderStrong,
    borderColor: "transparent",
    borderStyle: "solid",
    borderWidth: "0 0 1px",
    color: "inherit",
    flexShrink: 0,
    fontFamily: "inherit",
    // Below 16px a phone zooms the page when the field takes focus.
    fontSize: 16,
    fontVariantNumeric: "tabular-nums",
    height: 44,
    textAlign: "end",
    width: 112,
  },
});
