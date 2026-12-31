import * as stylex from "@stylexjs/stylex";
import { typography } from "@rakoi/web-ui/lib/tokens.stylex";

/** Shared by the shell's dialogs, which also open over Tailwind screens. */
export const dialogStyles = stylex.create({
  content: {
    fontFamily: typography.fontSans,
    lineHeight: 1.4,
  },
  form: {
    display: "flex",
    flexDirection: "column",
    gap: 16,
  },
  field: {
    display: "flex",
    flexDirection: "column",
    gap: 6,
  },
  control: {
    height: 44,
  },
  button: {
    height: 44,
  },
});
