"use client";

/*
 * Derived from shadcn/ui (MIT, Copyright (c) 2023 shadcn) and
 * shadcn-labs/shadcn-cssinjs (MIT, Copyright (c) 2026 Shadcn Labs).
 * License texts: https://github.com/niway-dev/niway-ui/blob/main/NOTICE
 *
 * A message in the flow of the page. A direct child `<svg>` is laid out as its
 * icon, in a column of its own (`:has(> svg)`); size it at the call site.
 *
 * It has `role="alert"`, which screen readers announce at once. For a message
 * that is part of the page from the start, pass `role="note"` or `"status"`.
 */

import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import type * as React from "react";

import { colors, layout, radius, typography } from "@rakoi/web-ui/lib/tokens.stylex";
/* niway-ui alert @ 427454377dd3 */

const styles = stylex.create({
  root: {
    "--alert-text-column": {
      ":has(> svg)": "2",
      default: "1",
    },
    borderRadius: radius.lg,
    borderStyle: layout.cardBorderStyle,
    borderWidth: layout.borderWidth,
    boxSizing: "border-box",
    columnGap: layout.space3,
    display: "grid",
    fontFamily: typography.fontSans,
    fontSize: 13,
    gridTemplateColumns: {
      ":has(> svg)": "auto minmax(0, 1fr)",
      default: "minmax(0, 1fr)",
    },
    lineHeight: "20px",
    // A long word, such as a URL, breaks instead of widening the page.
    overflowWrap: "anywhere",
    paddingBlock: layout.space3,
    paddingInline: layout.space4,
    rowGap: layout.space1,
    width: "100%",
  },
  title: {
    color: "var(--alert-title, inherit)",
    fontFamily: typography.fontTitle,
    letterSpacing: typography.titleLetterSpacing,
    textTransform: typography.titleTransform,
    fontWeight: typography.weightTitle,
    gridColumnStart: "var(--alert-text-column)",
  },
  description: {
    color: "var(--alert-text, inherit)",
    gridColumnStart: "var(--alert-text-column)",
    textWrap: "pretty",
  },
  action: {
    color: "var(--alert-text, inherit)",
    display: "flex",
    flexWrap: "wrap",
    gap: layout.space2,
    gridColumnStart: "var(--alert-text-column)",
    marginTop: layout.space2,
  },
});

/** How far the hard shadow of a theme that has one reaches; none by default. */
const offset = `${layout.alertShadowOffset} ${layout.alertShadowOffset} 0`;
const tint = (tone: string) => `color-mix(in oklab, ${tone} ${layout.alertTint}, ${colors.card})`;
const edge = (tone: string) =>
  `color-mix(in oklab, ${tone} ${layout.alertBorderTint}, transparent)`;

/*
 * The icon carries the tone in every variant. It is the caller's own svg, so it
 * can only inherit: an alert with an icon takes the tone as its colour, and the
 * title, description and action set theirs back. `success`, `warning` and `info`
 * keep their text in the card colour, because a tone is not held to the contrast
 * that text needs; `destructive` is.
 */
const toned = (tone: string) => ({ ":has(> svg)": tone, default: colors.cardForeground });

const variants = stylex.create({
  default: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    boxShadow: `${offset} ${colors.border}`,
    color: colors.cardForeground,
  },
  info: {
    "--alert-text": colors.cardForeground,
    "--alert-title": colors.cardForeground,
    backgroundColor: colors.card,
    borderColor: colors.border,
    boxShadow: `${offset} ${colors.border}`,
    color: toned(colors.info),
  },
  success: {
    "--alert-text": colors.cardForeground,
    "--alert-title": colors.alertSuccessTitle,
    backgroundColor: tint(colors.success),
    borderColor: edge(colors.success),
    boxShadow: `${offset} ${edge(colors.success)}`,
    color: toned(colors.success),
  },
  warning: {
    "--alert-text": colors.cardForeground,
    "--alert-title": colors.cardForeground,
    backgroundColor: colors.alertWarningBackground,
    borderColor: colors.alertWarningBorder,
    boxShadow: `${offset} ${colors.alertWarningBorder}`,
    color: toned(colors.warning),
  },
  destructive: {
    "--alert-text": colors.alertDestructiveText,
    backgroundColor: tint(colors.destructive),
    borderColor: edge(colors.destructive),
    boxShadow: `${offset} ${edge(colors.destructive)}`,
    color: colors.destructive,
  },
});

export type AlertVariant = keyof typeof variants;

export type AlertProps = Omit<React.ComponentProps<"div">, "className" | "style"> & {
  variant?: AlertVariant;
  /** Consumer overrides. StyleX styles, never a className string. */
  style?: StyleXStyles;
};

const Alert = ({ variant = "default", style, ...props }: AlertProps) => (
  <div
    data-slot="alert"
    data-variant={variant}
    role="alert"
    {...stylex.props(styles.root, variants[variant], style)}
    {...props}
  />
);

export type AlertTitleProps = Omit<React.ComponentProps<"div">, "className" | "style"> & {
  style?: StyleXStyles;
};

const AlertTitle = ({ style, ...props }: AlertTitleProps) => (
  <div data-slot="alert-title" {...stylex.props(styles.title, style)} {...props} />
);

export type AlertDescriptionProps = Omit<React.ComponentProps<"div">, "className" | "style"> & {
  style?: StyleXStyles;
};

const AlertDescription = ({ style, ...props }: AlertDescriptionProps) => (
  <div data-slot="alert-description" {...stylex.props(styles.description, style)} {...props} />
);

export type AlertActionProps = Omit<React.ComponentProps<"div">, "className" | "style"> & {
  style?: StyleXStyles;
};

const AlertAction = ({ style, ...props }: AlertActionProps) => (
  <div data-slot="alert-action" {...stylex.props(styles.action, style)} {...props} />
);

export { Alert, AlertAction, AlertDescription, AlertTitle };
