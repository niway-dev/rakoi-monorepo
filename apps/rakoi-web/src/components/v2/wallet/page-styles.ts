import * as stylex from "@stylexjs/stylex";
import { colors, typography } from "@rakoi/web-ui/lib/tokens.stylex";

/** The frame both wallet tabs share, so the header stays put from one to the other. */
export const pageStyles = stylex.create({
  root: {
    color: colors.foreground,
    fontFamily: typography.fontSans,
    lineHeight: 1.4,
    paddingBlockEnd: 40,
    paddingBlockStart: 32,
    paddingInline: "clamp(16px, 10vw, 40px)",
  },
  columns: {
    display: "flex",
    flexWrap: "wrap",
    gap: "28px 48px",
    paddingBlockStart: 28,
  },
  main: {
    flexBasis: 460,
    flexGrow: 999,
    flexShrink: 1,
    minWidth: 0,
  },
  side: {
    flexBasis: 272,
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
  },
  loading: {
    display: "flex",
    flexDirection: "column",
    gap: 16,
  },
  loadingCard: {
    borderRadius: 24,
    height: 170,
    width: "100%",
  },
  loadingRows: {
    height: 240,
    width: "100%",
  },
});
