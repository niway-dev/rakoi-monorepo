"use client";

/*
 * Derived from shadcn/ui (MIT, Copyright (c) 2023 shadcn) and
 * shadcn-labs/shadcn-cssinjs (MIT, Copyright (c) 2026 Shadcn Labs).
 * License texts: https://github.com/niway-dev/niway-ui/blob/main/NOTICE
 *
 * An anchored panel that opens from a trigger and holds any content (a form, a
 * picker). Base UI gives the popup `role="dialog"`: name it with
 * `PopoverTitle` or `aria-label`.
 */

import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import type * as React from "react";

import { colors, layout, motion, typography } from "@rakoi/web-ui/lib/tokens.stylex";
import { popupStyles, usePopupLayer } from "@rakoi/web-ui/lib/popup";
/* niway-ui popover @ ac6ece619f82 */

const styles = stylex.create({
  positioner: {
    isolation: "isolate",
    outline: "none",
  },
  content: {
    // The enter/exit scale lives in a variable so the reduced-motion media
    // query can neutralise it: the data-attribute rules compile into a higher
    // StyleX priority layer than media queries.
    "--popover-enter-scale": {
      "@media (prefers-reduced-motion: reduce)": "scale(1)",
      default: "scale(0.95)",
    },
    display: "flex",
    flexDirection: "column",
    fontSize: 13,
    gap: layout.space3,
    lineHeight: "20px",
    maxHeight: "var(--available-height)",
    maxWidth: "var(--available-width)",
    opacity: {
      "[data-ending-style]": 0,
      "[data-starting-style]": 0,
      default: 1,
    },
    overflowY: "auto",
    padding: layout.space4,
    transform: {
      "[data-ending-style]": "var(--popover-enter-scale)",
      "[data-starting-style]": "var(--popover-enter-scale)",
      default: "scale(1)",
    },
    transformOrigin: "var(--transform-origin)",
    transitionDuration: {
      "@media (prefers-reduced-motion: reduce)": motion.durationFast,
      default: motion.durationBase,
    },
    transitionProperty: "opacity, transform",
    transitionTimingFunction: motion.easeStandard,
    width: "18rem",
  },
  header: {
    display: "flex",
    flexDirection: "column",
    gap: layout.space1,
  },
  title: {
    fontFamily: typography.fontTitle,
    letterSpacing: typography.titleLetterSpacing,
    textTransform: typography.titleTransform,
    fontSize: 14,
    fontWeight: typography.weightTitle,
    lineHeight: "20px",
    margin: 0,
  },
  description: {
    color: colors.mutedForeground,
    margin: 0,
  },
});

export type PopoverProps = PopoverPrimitive.Root.Props;

const Popover = (props: PopoverProps) => <PopoverPrimitive.Root data-slot="popover" {...props} />;

export type PopoverTriggerProps = PopoverPrimitive.Trigger.Props;

const PopoverTrigger = (props: PopoverTriggerProps) => (
  <PopoverPrimitive.Trigger data-slot="popover-trigger" {...props} />
);

export type PopoverCloseProps = PopoverPrimitive.Close.Props;

const PopoverClose = (props: PopoverCloseProps) => (
  <PopoverPrimitive.Close data-slot="popover-close" {...props} />
);

export type PopoverContentProps = Omit<PopoverPrimitive.Popup.Props, "className" | "style"> &
  Pick<
    PopoverPrimitive.Positioner.Props,
    "align" | "alignOffset" | "anchor" | "collisionPadding" | "side" | "sideOffset"
  > & {
    /** Consumer overrides. StyleX styles, never a className string. */
    style?: StyleXStyles;
    /** Where the portal mounts; pass an element to keep a scoped theme's tokens. */
    container?: PopoverPrimitive.Portal.Props["container"];
  };

const PopoverContent = ({
  side = "bottom",
  sideOffset = 4,
  align = "center",
  alignOffset = 0,
  anchor,
  collisionPadding,
  container,
  style,
  children,
  ...props
}: PopoverContentProps) => {
  const layer = usePopupLayer();
  return (
    <PopoverPrimitive.Portal container={container}>
      <PopoverPrimitive.Positioner
        align={align}
        alignOffset={alignOffset}
        anchor={anchor}
        collisionPadding={collisionPadding}
        side={side}
        sideOffset={sideOffset}
        {...stylex.props(styles.positioner, layer)}
      >
        <PopoverPrimitive.Popup
          data-slot="popover-content"
          {...stylex.props(popupStyles.surface, popupStyles.menuShape, styles.content, style)}
          {...props}
        >
          {children}
        </PopoverPrimitive.Popup>
      </PopoverPrimitive.Positioner>
    </PopoverPrimitive.Portal>
  );
};

export type PopoverHeaderProps = Omit<React.ComponentProps<"div">, "className" | "style"> & {
  style?: StyleXStyles;
};

const PopoverHeader = ({ style, ...props }: PopoverHeaderProps) => (
  <div data-slot="popover-header" {...stylex.props(styles.header, style)} {...props} />
);

export type PopoverTitleProps = Omit<PopoverPrimitive.Title.Props, "className" | "style"> & {
  style?: StyleXStyles;
};

const PopoverTitle = ({ style, ...props }: PopoverTitleProps) => (
  <PopoverPrimitive.Title
    data-slot="popover-title"
    {...stylex.props(styles.title, style)}
    {...props}
  />
);

export type PopoverDescriptionProps = Omit<
  PopoverPrimitive.Description.Props,
  "className" | "style"
> & {
  style?: StyleXStyles;
};

const PopoverDescription = ({ style, ...props }: PopoverDescriptionProps) => (
  <PopoverPrimitive.Description
    data-slot="popover-description"
    {...stylex.props(styles.description, style)}
    {...props}
  />
);

export {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
};
