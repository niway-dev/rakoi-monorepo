import type { ComponentProps, ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { createLink } from "@tanstack/react-router";
import { brand } from "@rakoi/web-ui/lib/rakoi.stylex";
import { colors, typography } from "@rakoi/web-ui/lib/tokens.stylex";

const styles = stylex.create({
  root: {
    alignItems: "center",
    backgroundColor: {
      default: "transparent",
      ":hover": colors.secondary,
      '[aria-current="page"]': colors.primary,
    },
    borderRadius: 14,
    boxSizing: "border-box",
    color: colors.foreground,
    display: "flex",
    fontFamily: typography.fontSans,
    fontSize: 15,
    fontWeight: 600,
    gap: 14,
    lineHeight: 1.4,
    minHeight: 48,
    outlineColor: colors.ring,
    outlineOffset: -2,
    outlineStyle: { default: "none", ":focus-visible": "solid" },
    outlineWidth: 2,
    paddingBlock: 0,
    paddingInline: 12,
    textDecorationLine: "none",
  },
  icon: {
    alignItems: "center",
    color: brand.textAccent,
    display: "flex",
    flexShrink: 0,
    justifyContent: "center",
    width: 40,
  },
  label: {
    flex: 1,
    minWidth: 0,
  },
});

type NavRowAnchorProps = Omit<ComponentProps<"a">, "className" | "style"> & {
  icon: ReactNode;
  /** A badge or a figure at the end of the row. */
  trailing?: ReactNode;
};

function NavRowAnchor({ icon, trailing, children, ...props }: NavRowAnchorProps) {
  return (
    <a {...props} {...stylex.props(styles.root)}>
      <span aria-hidden="true" {...stylex.props(styles.icon)}>
        {icon}
      </span>
      <span {...stylex.props(styles.label)}>{children}</span>
      {trailing}
    </a>
  );
}

/** A sidebar destination; the router marks it `aria-current="page"` while open. */
export const NavRow = createLink(NavRowAnchor);
