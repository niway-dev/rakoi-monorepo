import * as stylex from "@stylexjs/stylex";
import { brand } from "@rakoi/web-ui/lib/rakoi.stylex";
import { colors } from "@rakoi/web-ui/lib/tokens.stylex";

/** Shared by the sections of the people and settings sheet. */
export const sheetStyles = stylex.create({
  section: {
    display: "flex",
    flexDirection: "column",
  },
  heading: {
    fontSize: 20,
    paddingBlockEnd: 8,
  },
  label: {
    color: colors.mutedForeground,
    fontSize: 14,
    fontWeight: 400,
  },
  list: {
    listStyle: "none",
    margin: 0,
    padding: 0,
  },
  row: {
    alignItems: "center",
    borderBottomColor: colors.border,
    borderBottomStyle: "solid",
    borderBottomWidth: 1,
    display: "flex",
    gap: 14,
    minHeight: 60,
    paddingBlock: 8,
  },
  shareRow: {
    gap: 8,
  },
  text: {
    display: "flex",
    flex: 1,
    flexDirection: "column",
    minWidth: 0,
    overflowWrap: "anywhere",
  },
  name: {
    fontSize: 16,
    fontWeight: 500,
  },
  secondary: {
    color: colors.mutedForeground,
    fontSize: 14,
  },
  button: {
    flexShrink: 0,
    fontSize: 14,
    fontWeight: 600,
    height: 44,
    textDecorationLine: "none",
  },
  iconButton: {
    flexShrink: 0,
    height: 44,
    width: 44,
  },
  textButton: {
    alignSelf: "flex-start",
    color: brand.textAccent,
    fontSize: 15,
    fontWeight: 600,
    gap: 8,
    height: 44,
    paddingInline: 0,
  },
  input: {
    height: 44,
  },
});
