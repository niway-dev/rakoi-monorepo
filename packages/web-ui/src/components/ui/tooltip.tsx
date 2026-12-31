"use client";

/*
 * Derived from shadcn/ui (MIT, Copyright (c) 2023 shadcn) and
 * shadcn-labs/shadcn-cssinjs (MIT, Copyright (c) 2026 Shadcn Labs).
 * License texts: https://github.com/niway-dev/niway-ui/blob/main/NOTICE
 *
 * A short label shown on hover and on keyboard focus. It is visual only (Base
 * UI does not link it to the trigger, and touch devices never show it), so the
 * trigger needs its own accessible name and the tooltip must not carry anything
 * the user cannot get otherwise.
 *
 * Wrap the app in one `<TooltipProvider>` so that, after one tooltip has
 * opened, its neighbours open without waiting again.
 */

import { useDirection } from "@base-ui/react/direction-provider";
import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip";
import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";

import { colors, layout, motion, radius, typography } from "@rakoi/web-ui/lib/tokens.stylex";
/* niway-ui tooltip @ 7c59b01a85ff */

const styles = stylex.create({
  positioner: {
    isolation: "isolate",
    outline: "none",
    paddingBottom: {
      "[data-side='top']": layout.tooltipArrowSize,
      default: 0,
    },
    paddingLeft: {
      "[data-side='right']": layout.tooltipArrowSize,
      "[data-side='inline-start'][data-direction='rtl']": layout.tooltipArrowSize,
      "[data-side='inline-end'][data-direction='ltr']": layout.tooltipArrowSize,
      default: 0,
    },
    paddingRight: {
      "[data-side='left']": layout.tooltipArrowSize,
      "[data-side='inline-start'][data-direction='ltr']": layout.tooltipArrowSize,
      "[data-side='inline-end'][data-direction='rtl']": layout.tooltipArrowSize,
      default: 0,
    },
    paddingTop: {
      "[data-side='bottom']": layout.tooltipArrowSize,
      default: 0,
    },
    // Above dialogs (60) and toasts (70), which may hold the trigger.
    zIndex: 80,
  },
  content: {
    "--tooltip-enter-scale": {
      "@media (prefers-reduced-motion: reduce)": "scale(1)",
      default: "scale(0.95)",
    },
    backgroundColor: colors.foreground,
    borderColor: {
      default: "transparent",
      "@media (forced-colors: active)": "CanvasText",
    },
    borderRadius: radius.tooltip,
    borderStyle: "solid",
    borderWidth: {
      default: 0,
      "@media (forced-colors: active)": 1,
    },
    boxSizing: "border-box",
    color: colors.background,
    fontFamily: typography.fontSans,
    fontSize: typography.sizeTooltip,
    lineHeight: typography.lineHeightTooltip,
    maxWidth: "20rem",
    opacity: {
      "[data-ending-style]": 0,
      "[data-starting-style]": 0,
      default: 1,
    },
    paddingBlock: layout.tooltipPaddingBlock,
    paddingInline: layout.tooltipPaddingInline,
    position: "relative",
    textWrap: "balance",
    transform: {
      "[data-ending-style]": "var(--tooltip-enter-scale)",
      "[data-starting-style]": "var(--tooltip-enter-scale)",
      default: "scale(1)",
    },
    transformOrigin: "var(--transform-origin)",
    transitionDuration: {
      "@media (prefers-reduced-motion: reduce)": motion.durationFast,
      // Set when a neighbour was already open, and for focus and dismissal.
      "[data-instant]": "0s",
      default: motion.durationBase,
    },
    transitionProperty: "opacity, transform",
    transitionTimingFunction: motion.easeStandard,
  },
  arrow: {
    "--tooltip-arrow-rotate": {
      default: "0deg",
      "[data-side='bottom']": "180deg",
      "[data-side='left']": "-90deg",
      "[data-side='right']": "90deg",
      "[data-side='inline-start'][data-direction='ltr']": "-90deg",
      "[data-side='inline-start'][data-direction='rtl']": "90deg",
      "[data-side='inline-end'][data-direction='ltr']": "90deg",
      "[data-side='inline-end'][data-direction='rtl']": "-90deg",
    },
    bottom: {
      "[data-side='bottom']": "100%",
      default: null,
    },
    color: {
      "@media (forced-colors: active)": "CanvasText",
      default: colors.foreground,
    },
    height: {
      "[data-side='left']": `calc(2 * ${layout.tooltipArrowSize})`,
      "[data-side='right']": `calc(2 * ${layout.tooltipArrowSize})`,
      "[data-side='inline-start']": `calc(2 * ${layout.tooltipArrowSize})`,
      "[data-side='inline-end']": `calc(2 * ${layout.tooltipArrowSize})`,
      default: layout.tooltipArrowSize,
    },
    left: {
      "[data-side='left']": "100%",
      "[data-side='inline-start'][data-direction='ltr']": "100%",
      "[data-side='inline-end'][data-direction='rtl']": "100%",
      default: null,
    },
    pointerEvents: "none",
    position: "absolute",
    right: {
      "[data-side='right']": "100%",
      "[data-side='inline-start'][data-direction='rtl']": "100%",
      "[data-side='inline-end'][data-direction='ltr']": "100%",
      default: null,
    },
    top: {
      "[data-side='top']": "100%",
      default: null,
    },
    width: {
      "[data-side='left']": layout.tooltipArrowSize,
      "[data-side='right']": layout.tooltipArrowSize,
      "[data-side='inline-start']": layout.tooltipArrowSize,
      "[data-side='inline-end']": layout.tooltipArrowSize,
      default: `calc(2 * ${layout.tooltipArrowSize})`,
    },
  },
  arrowIcon: {
    display: "block",
    fill: "currentColor",
    height: layout.tooltipArrowSize,
    left: "50%",
    position: "absolute",
    top: "50%",
    transform: "translate(-50%, -50%) rotate(var(--tooltip-arrow-rotate, 0deg))",
    width: `calc(2 * ${layout.tooltipArrowSize})`,
  },
});

export type TooltipProviderProps = TooltipPrimitive.Provider.Props;

const TooltipProvider = (props: TooltipProviderProps) => <TooltipPrimitive.Provider {...props} />;

export type TooltipProps = TooltipPrimitive.Root.Props;

const Tooltip = (props: TooltipProps) => <TooltipPrimitive.Root data-slot="tooltip" {...props} />;

export type TooltipTriggerProps = TooltipPrimitive.Trigger.Props;

const TooltipTrigger = (props: TooltipTriggerProps) => (
  <TooltipPrimitive.Trigger data-slot="tooltip-trigger" {...props} />
);

export type TooltipContentProps = Omit<TooltipPrimitive.Popup.Props, "className" | "style"> &
  Pick<
    TooltipPrimitive.Positioner.Props,
    "align" | "alignOffset" | "arrowPadding" | "side" | "sideOffset"
  > & {
    /** Consumer overrides. StyleX styles, never a className string. */
    style?: StyleXStyles;
    /** Where the portal mounts; pass an element to keep a scoped theme's tokens. */
    container?: TooltipPrimitive.Portal.Props["container"];
  };

const TooltipContent = ({
  side = "top",
  sideOffset = 6,
  align = "center",
  alignOffset = 0,
  arrowPadding = 0,
  container,
  style,
  children,
  ...props
}: TooltipContentProps) => {
  const direction = useDirection();
  return (
    <TooltipPrimitive.Portal container={container}>
      <TooltipPrimitive.Positioner
        align={align}
        alignOffset={alignOffset}
        arrowPadding={arrowPadding}
        data-direction={direction}
        side={side}
        sideOffset={sideOffset}
        {...stylex.props(styles.positioner)}
      >
        <TooltipPrimitive.Popup
          data-slot="tooltip-content"
          {...stylex.props(styles.content, style)}
          {...props}
        >
          <TooltipPrimitive.Arrow
            data-direction={direction}
            data-slot="tooltip-arrow"
            {...stylex.props(styles.arrow)}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 16 8"
              preserveAspectRatio="none"
              {...stylex.props(styles.arrowIcon)}
            >
              <path d="M0 0H16L8 8Z" />
            </svg>
          </TooltipPrimitive.Arrow>
          {children}
        </TooltipPrimitive.Popup>
      </TooltipPrimitive.Positioner>
    </TooltipPrimitive.Portal>
  );
};

export { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger };
