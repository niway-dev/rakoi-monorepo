"use client";

/*
 * Derived from shadcn/ui (MIT, Copyright (c) 2023 shadcn) and
 * shadcn-labs/shadcn-cssinjs (MIT, Copyright (c) 2026 Shadcn Labs).
 * License texts: https://github.com/niway-dev/niway-ui/blob/main/NOTICE
 *
 * Tabs in two looks: a segmented control (`default`) and an underline
 * (`line`), horizontal or vertical. Arrow keys move between tabs, Enter or
 * Space selects (`activateOnFocus` on the list selects as focus moves). Forced
 * colors drop the backgrounds and box-shadows that mark the active tab, so that
 * mode fills it with `Highlight`.
 */

import { Tabs as TabsPrimitive } from "@base-ui/react/tabs";
import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import * as React from "react";

import { colors, layout, motion, radius, shadows, typography } from "@rakoi/web-ui/lib/tokens.stylex";
/* niway-ui tabs @ 247e8b37c2dc */

const activeTextInForcedColors = {
  "[data-active]": "HighlightText",
  "[data-disabled]": "GrayText",
  default: "CanvasText",
} as const;

const styles = stylex.create({
  root: {
    display: "flex",
    flexDirection: {
      "[data-orientation=vertical]": "row",
      default: "column",
    },
    fontFamily: typography.fontSans,
    gap: layout.space3,
  },
  list: {
    display: "flex",
    flexDirection: {
      "[data-orientation=vertical]": "column",
      default: "row",
    },
    flexShrink: 0,
    gap: layout.tabsGap,
    maxWidth: "100%",
    overflowX: "auto",
  },
  tab: {
    alignItems: "center",
    borderStyle: "none",
    boxSizing: "border-box",
    color: {
      ":hover": colors.foreground,
      "[data-active]": colors.foreground,
      "[data-disabled]": colors.mutedForeground,
      default: colors.mutedForeground,
      "@media (forced-colors: active)": activeTextInForcedColors,
    },
    cursor: {
      "[data-disabled]": "not-allowed",
      default: "pointer",
    },
    display: "inline-flex",
    flexShrink: 0,
    fontFamily: "inherit",
    fontSize: typography.sizeControl,
    fontWeight: typography.weightTab,
    fontVariantCaps: typography.labelCaps,
    letterSpacing: typography.labelLetterSpacing,
    textTransform: typography.labelTransform,
    // Without this, a backplate behind the text would hide HighlightText.
    forcedColorAdjust: {
      "[data-active]": "none",
      default: "auto",
    },
    gap: layout.space2,
    height: layout.tabsHeight,
    justifyContent: {
      "[data-orientation=vertical]": "flex-start",
      default: "center",
    },
    lineHeight: "20px",
    opacity: {
      "[data-disabled]": 0.5,
      default: 1,
    },
    outlineColor: {
      default: colors.ring,
      "@media (forced-colors: active)": {
        "[data-active]": "HighlightText",
        default: "Highlight",
      },
    },
    outlineOffset: -2,
    outlineStyle: {
      ":focus-visible": "solid",
      default: "none",
    },
    outlineWidth: 2,
    paddingBlock: 0,
    paddingInline: layout.space3,
    transitionDuration: {
      "@media (prefers-reduced-motion: reduce)": "0s",
      default: motion.durationFast,
    },
    transitionProperty: "background-color, box-shadow, color",
    transitionTimingFunction: motion.easeStandard,
    userSelect: "none",
    whiteSpace: "nowrap",
  },
  panel: {
    borderRadius: radius.sm,
    flex: 1,
    fontSize: 14,
    lineHeight: "20px",
    minWidth: 0,
    outlineColor: colors.ring,
    outlineOffset: 2,
    outlineStyle: {
      ":focus-visible": "solid",
      default: "none",
    },
    outlineWidth: 2,
  },
});

const listVariants = stylex.create({
  default: {
    alignSelf: "flex-start",
    backgroundColor: colors.tabsListBackground,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderStyle: "solid",
    borderWidth: layout.tabsListBorderWidth,
    boxShadow: shadows.tabsList,
    boxSizing: "border-box",
    padding: layout.tabsListPadding,
  },
  // The rule runs the whole width of the panel, past the last tab.
  line: {
    alignSelf: "stretch",
    boxShadow: {
      "[data-orientation=vertical]": `inset calc(-1 * ${layout.tabsLineWidth}) 0 0 ${colors.border}`,
      default: `inset 0 calc(-1 * ${layout.tabsLineWidth}) 0 ${colors.border}`,
    },
  },
});

const tabVariants = stylex.create({
  default: {
    backgroundColor: {
      "[data-active]": colors.tabsActiveBackground,
      default: "transparent",
      "@media (forced-colors: active)": {
        "[data-active]": "Highlight",
        default: "transparent",
      },
    },
    // The rule between two cells, on the side of the next tab; a theme gives it a width.
    borderBlockEndWidth: {
      ":last-child": 0,
      "[data-orientation=vertical]": { ":last-child": 0, default: layout.tabsDividerWidth },
      default: 0,
    },
    borderColor: colors.border,
    borderInlineEndWidth: {
      ":last-child": 0,
      "[data-orientation=vertical]": 0,
      default: layout.tabsDividerWidth,
    },
    borderInlineStartWidth: 0,
    borderBlockStartWidth: 0,
    borderRadius: radius.tabs,
    borderStyle: "solid",
    boxShadow: {
      "[data-active]": shadows.tabsActive,
      default: "none",
    },
    color: {
      ":hover": colors.foreground,
      "[data-active]": colors.tabsActiveForeground,
      "[data-disabled]": colors.tabsForeground,
      default: colors.tabsForeground,
      "@media (forced-colors: active)": activeTextInForcedColors,
    },
  },
  line: {
    backgroundColor: {
      "[data-active]": colors.tabsLineActiveBackground,
      default: "transparent",
      "@media (forced-colors: active)": {
        "[data-active]": "Highlight",
        default: "transparent",
      },
    },
    boxShadow: {
      "[data-active]": `inset 0 calc(-1 * ${layout.tabsLineIndicatorWidth}) 0 ${colors.tabsLineIndicator}`,
      "[data-orientation=vertical][data-active]": `inset calc(-1 * ${layout.tabsLineIndicatorWidth}) 0 0 ${colors.tabsLineIndicator}`,
      default: "none",
    },
  },
});

export type TabsVariant = keyof typeof listVariants;

const TabsVariantContext = React.createContext<TabsVariant>("default");

export type TabsProps = Omit<TabsPrimitive.Root.Props, "className" | "style"> & {
  /** Consumer overrides. StyleX styles, never a className string. */
  style?: StyleXStyles;
};

const Tabs = ({ style, ...props }: TabsProps) => (
  <TabsPrimitive.Root data-slot="tabs" {...stylex.props(styles.root, style)} {...props} />
);

export type TabsListProps = Omit<TabsPrimitive.List.Props, "className" | "style"> & {
  style?: StyleXStyles;
  variant?: TabsVariant;
};

const TabsList = ({ variant = "default", style, ...props }: TabsListProps) => (
  <TabsVariantContext.Provider value={variant}>
    <TabsPrimitive.List
      data-slot="tabs-list"
      data-variant={variant}
      {...stylex.props(styles.list, listVariants[variant], style)}
      {...props}
    />
  </TabsVariantContext.Provider>
);

export type TabsTriggerProps = Omit<TabsPrimitive.Tab.Props, "className" | "style"> & {
  style?: StyleXStyles;
};

const TabsTrigger = ({ style, ...props }: TabsTriggerProps) => {
  const variant = React.useContext(TabsVariantContext);
  return (
    <TabsPrimitive.Tab
      data-slot="tabs-trigger"
      {...stylex.props(styles.tab, tabVariants[variant], style)}
      {...props}
    />
  );
};

export type TabsContentProps = Omit<TabsPrimitive.Panel.Props, "className" | "style"> & {
  style?: StyleXStyles;
};

const TabsContent = ({ style, ...props }: TabsContentProps) => (
  <TabsPrimitive.Panel data-slot="tabs-content" {...stylex.props(styles.panel, style)} {...props} />
);

export { Tabs, TabsContent, TabsList, TabsTrigger };
