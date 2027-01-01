import * as stylex from "@stylexjs/stylex";
import { brand } from "@rakoi/web-ui/lib/rakoi.stylex";
import { colors, typography } from "@rakoi/web-ui/lib/tokens.stylex";

/** The frame of the sheet's forms: what scrolls, the name field and the save button. */
export const sheetStyles = stylex.create({
  form: {
    display: "flex",
    flexDirection: "column",
    flexGrow: 1,
    minHeight: 0,
  },
  body: {
    display: "flex",
    flexDirection: "column",
    flexGrow: 1,
    minHeight: 0,
    overflowY: "auto",
    paddingBlock: "4px 24px",
    paddingInline: "clamp(16px, 7vw, 28px)",
  },
  description: {
    borderBlockEndColor: brand.borderStrong,
    borderBlockEndStyle: "solid",
    borderBlockEndWidth: 1,
    display: "flex",
    flexDirection: "column",
    paddingBlockStart: 16,
  },
  descriptionLabel: {
    color: colors.mutedForeground,
    fontSize: 14,
  },
  descriptionInput: {
    backgroundColor: "transparent",
    borderStyle: "none",
    color: "inherit",
    fontFamily: "inherit",
    fontSize: 20,
    fontWeight: 500,
    minHeight: 44,
    padding: 0,
  },
  footer: {
    display: "flex",
    flexDirection: "column",
    gap: 8,
    paddingBlock: "12px 28px",
    paddingInline: "clamp(16px, 7vw, 28px)",
  },
  // The same soft button as the sidebar's Add.
  submit: {
    backgroundColor: { default: colors.primary, ":hover": brand.surfaceHover },
    borderColor: colors.border,
    borderRadius: 16,
    color: brand.textAccent,
    fontFamily: typography.fontSans,
    fontSize: 17,
    fontWeight: 600,
    height: 56,
    width: "100%",
  },
});
