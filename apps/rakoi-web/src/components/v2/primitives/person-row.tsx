import type { ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { text } from "@rakoi/web-ui/lib/rakoi-text.stylex";
import { colors, typography } from "@rakoi/web-ui/lib/tokens.stylex";
import { InitialsAvatar } from "./initials-avatar";

const styles = stylex.create({
  root: {
    alignItems: "center",
    borderBottomColor: colors.border,
    borderBottomStyle: "solid",
    borderBottomWidth: { default: 1, ":last-child": 0 },
    color: colors.foreground,
    display: "flex",
    fontFamily: typography.fontSans,
    gap: 14,
    lineHeight: 1.4,
    minHeight: 68,
    paddingBlock: 8,
  },
  divided: {
    borderBottomWidth: 1,
  },
  text: {
    display: "flex",
    flex: 1,
    flexDirection: "column",
    minWidth: 0,
  },
  name: {
    fontSize: 16,
    fontWeight: 500,
    overflowWrap: "anywhere",
  },
  secondary: {
    color: colors.mutedForeground,
    fontSize: 13,
    overflowWrap: "anywhere",
  },
});

export type PersonRowProps = {
  name: ReactNode;
  /** The person the initials come from. */
  avatarName: string;
  avatarImage?: string | null;
  figure?: ReactNode;
  secondary?: ReactNode;
  action?: ReactNode;
  /** Keeps the line under the last row, when the list is closed by one. */
  keepDivider?: boolean;
};

export function PersonRow({
  name,
  avatarName,
  avatarImage,
  figure,
  secondary,
  action,
  keepDivider,
}: PersonRowProps) {
  return (
    <div {...stylex.props(styles.root, keepDivider && styles.divided)}>
      <InitialsAvatar name={avatarName} image={avatarImage} />
      <div {...stylex.props(styles.text)}>
        <span {...stylex.props(styles.name)}>{name}</span>
        {figure != null && <span {...stylex.props(text.figure)}>{figure}</span>}
        {secondary != null && <span {...stylex.props(styles.secondary)}>{secondary}</span>}
      </div>
      {action}
    </div>
  );
}
