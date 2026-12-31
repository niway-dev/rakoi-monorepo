import type { ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { text } from "@rakoi/web-ui/lib/rakoi-text.stylex";
import { colors, typography } from "@rakoi/web-ui/lib/tokens.stylex";

const styles = stylex.create({
  root: {
    alignItems: "center",
    display: "flex",
    // On the narrowest phones the action moves under the title.
    flexWrap: "wrap",
    gap: 12,
    justifyContent: "space-between",
    minHeight: 48,
  },
  title: {
    color: colors.foreground,
    fontFamily: typography.fontSans,
    fontSize: 20,
  },
});

export function SectionHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div {...stylex.props(styles.root)}>
      <h2 {...stylex.props(text.title, styles.title)}>{title}</h2>
      {action}
    </div>
  );
}
