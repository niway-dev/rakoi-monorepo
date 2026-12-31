"use client";

/*
 * Derived from shadcn/ui (MIT, Copyright (c) 2023 shadcn) and
 * shadcn-labs/shadcn-cssinjs (MIT, Copyright (c) 2026 Shadcn Labs).
 * License texts: https://github.com/niway-dev/niway-ui/blob/main/NOTICE
 *
 * The look every text field shares: Input and Textarea apply `control` first
 * and then their own box. State is read from DOM attributes: `:disabled` for
 * disabled, `[readonly]` for read-only text controls, `[data-invalid]` (set by Base UI Field.Root invalid) and
 * `[aria-invalid="true"]` for invalid. Invalid selectors repeat the attribute
 * so they beat `:hover` and `:focus-visible`; a separate focused-invalid rule
 * raises the destructive halo from 20% to 55%, so keyboard focus stays visible
 * on an invalid control.
 */

import * as stylex from "@stylexjs/stylex";

import { colors, layout, motion, radius, shadows, typography } from "@rakoi/web-ui/lib/tokens.stylex";
/* niway-ui field-control @ 9dd63ddcef04 */

const fieldControlStyles = stylex.create({
  control: {
    "::placeholder": {
      color: colors.mutedForeground,
      opacity: 1,
    },
    backgroundColor: {
      ":disabled": `color-mix(in oklab, ${colors.muted} 50%, ${colors.background})`,
      "[readonly]": `color-mix(in oklab, ${colors.muted} 50%, ${colors.background})`,
      default: colors.fieldBackground,
    },
    borderColor: {
      ":focus-visible": colors.ring,
      ":hover:not(:disabled)": colors.ring,
      default: colors.input,
      "[data-invalid][data-invalid]": colors.destructive,
      '[aria-invalid="true"][aria-invalid="true"]': colors.destructive,
    },
    borderRadius: radius.field,
    borderStyle: "solid",
    borderWidth: {
      default: layout.fieldBorderWidth,
      "@media (forced-colors: active)": layout.forcedFieldBorderWidth,
    },
    boxShadow: {
      ":focus-visible": shadows.fieldFocus,
      default: shadows.field,
      "[data-invalid][data-invalid]": shadows.fieldInvalid,
      '[aria-invalid="true"][aria-invalid="true"]': shadows.fieldInvalid,
      "[data-invalid][data-invalid]:focus-visible": shadows.fieldInvalidFocus,
      '[aria-invalid="true"][aria-invalid="true"]:focus-visible': shadows.fieldInvalidFocus,
    },
    boxSizing: "border-box",
    color: {
      ":disabled": colors.mutedForeground,
      "[readonly]": colors.mutedForeground,
      default: colors.foreground,
    },
    cursor: {
      ":disabled": "not-allowed",
      default: "auto",
    },
    fontFamily: typography.fontSans,
    fontSize: typography.sizeControl,
    lineHeight: "20px",
    opacity: {
      ":disabled": 0.5,
      default: 1,
    },
    outline: "none",
    // Forced colors removes the shadow that shows focus. The width is 0 unless a theme sets it.
    // Only that mode gets longhands, so a consumer's `outline` override still applies elsewhere.
    outlineColor: { default: null, "@media (forced-colors: active)": "Highlight" },
    outlineOffset: { default: null, "@media (forced-colors: active)": 2 },
    outlineStyle: {
      default: null,
      "@media (forced-colors: active)": { ":focus-visible": "solid", default: null },
    },
    outlineWidth: { default: null, "@media (forced-colors: active)": layout.forcedFocusWidth },
    transitionDuration: {
      "@media (prefers-reduced-motion: reduce)": "0s",
      default: motion.durationFast,
    },
    transitionProperty: "background-color, border-color, box-shadow, color, opacity",
    transitionTimingFunction: motion.easeStandard,
    width: "100%",
  },
});

export { fieldControlStyles };
