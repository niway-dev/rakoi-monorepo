"use client";

/*
 * Derived from shadcn/ui (MIT, Copyright (c) 2023 shadcn) and
 * shadcn-labs/shadcn-cssinjs (MIT, Copyright (c) 2026 Shadcn Labs).
 * License texts: https://github.com/niway-dev/niway-ui/blob/main/NOTICE
 */

import { Select as SelectPrimitive } from "@base-ui/react/select";
import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import { CheckIcon, ChevronDownIcon, ChevronUpIcon } from "lucide-react";
import type * as React from "react";

import { colors, layout, motion, radius, shadows, typography } from "@rakoi/web-ui/lib/tokens.stylex";
import { popupStyles, usePopupLayer } from "@rakoi/web-ui/lib/popup";
/* niway-ui select @ af9ba81fc40a */

const styles = stylex.create({
  trigger: {
    // The chevron is a child, so the open state reaches it through a variable.
    "--select-icon-turn": {
      "[data-popup-open]": "180deg",
      default: "0deg",
    },
    alignItems: "center",
    backgroundColor: colors.fieldBackground,
    // Invalid comes from Base UI's `[data-invalid]` (set by <Field.Root invalid>)
    // and from an explicit `aria-invalid` prop. The attribute is doubled on
    // purpose: StyleX groups equal declarations into one priority layer, and
    // the extra attribute raises the selector's specificity above
    // `[data-popup-open]`, `:hover` and `:focus-visible`, so an invalid trigger
    // stays destructive in every state.
    borderColor: {
      "[data-popup-open]": colors.ring,
      ":focus-visible": colors.ring,
      ":hover": colors.ring,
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
    // An invalid trigger keeps its destructive border but must still show a
    // visible keyboard focus ring: focused invalid states use a stronger
    // destructive halo than the resting invalid shadow.
    boxShadow: {
      ":focus-visible": shadows.fieldFocus,
      default: shadows.field,
      "[data-invalid][data-invalid]": shadows.fieldInvalid,
      '[aria-invalid="true"][aria-invalid="true"]': shadows.fieldInvalid,
      "[data-invalid][data-invalid]:focus-visible": shadows.fieldInvalidFocus,
      '[aria-invalid="true"][aria-invalid="true"]:focus-visible': shadows.fieldInvalidFocus,
    },
    color: colors.foreground,
    cursor: {
      ":disabled": "not-allowed",
      "[data-disabled]": "not-allowed",
      default: "pointer",
    },
    display: "flex",
    fontFamily: typography.fontSans,
    fontSize: typography.sizeControl,
    gap: 6,
    justifyContent: "space-between",
    lineHeight: "20px",
    opacity: {
      ":disabled": 0.5,
      "[data-disabled]": 0.5,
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
    paddingBlock: 0,
    paddingInline: layout.space3,
    transitionDuration: {
      "@media (prefers-reduced-motion: reduce)": "0s",
      default: motion.durationFast,
    },
    transitionProperty: "background-color, border-color, box-shadow",
    transitionTimingFunction: motion.easeStandard,
    userSelect: "none",
    whiteSpace: "nowrap",
    width: "100%",
  },
  triggerDefault: {
    height: layout.controlHeight,
  },
  triggerSm: {
    borderRadius: radius.sm,
    fontSize: 12,
    height: 28,
  },
  triggerIcon: {
    alignItems: "center",
    color: colors.mutedForeground,
    display: "inline-flex",
    flexShrink: 0,
    justifyContent: "center",
    pointerEvents: "none",
    transform: "rotate(var(--select-icon-turn, 0deg))",
    transitionDuration: {
      "@media (prefers-reduced-motion: reduce)": "0s",
      default: motion.durationFast,
    },
    transitionProperty: "transform",
    transitionTimingFunction: motion.easeStandard,
  },
  value: {
    display: "flex",
    flex: 1,
    minWidth: 0,
    overflow: "hidden",
    textAlign: "left",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  positioner: {
    isolation: "isolate",
    outline: "none",
  },
  content: {
    display: "flex",
    flexDirection: "column",
    isolation: "isolate",
    // The popup is the height-constrained flex column; the list is the single
    // shrinking child. A consumer `style={{ maxHeight: 200 }}` on SelectContent
    // therefore caps the popup (border-box, so the 1 px border is inside the
    // 200 px) and the list fills the remaining content box and still scrolls
    // to its last item.
    maxHeight: "var(--available-height)",
    minWidth: "9rem",
    // A select popup fades only: Base UI measures an aligned popup (the default
    // overlaps the trigger) and owns its transform origin, so a scale would
    // skew the measurement.
    opacity: {
      "[data-ending-style]": 0,
      "[data-starting-style]": 0,
      default: 1,
    },
    // The absolutely positioned scroll arrows anchor to the popup.
    overflow: "hidden",
    position: "relative",
    transitionDuration: {
      "@media (prefers-reduced-motion: reduce)": motion.durationFast,
      default: motion.durationBase,
    },
    transitionProperty: "opacity",
    transitionTimingFunction: motion.easeStandard,
    width: "var(--anchor-width)",
  },
  list: {
    boxSizing: "border-box",
    flex: "1 1 auto",
    minHeight: 0,
    overflowY: "auto",
    // Both scroll arrows are 24px tall (16px icon + 2 x 4px padding). This
    // padding keeps a keyboard-highlighted item scrolled clear of them.
    padding: layout.space1,
    scrollPaddingBlock: layout.space6,
  },
  group: {
    scrollMarginBlock: layout.space1,
  },
  itemText: {
    alignItems: "center",
    display: "flex",
    flex: 1,
    gap: layout.space2,
    minWidth: 0,
    whiteSpace: "nowrap",
  },
  itemIndicator: {
    alignItems: "center",
    color: colors.optionIndicator,
    display: "flex",
    height: 16,
    justifyContent: "center",
    pointerEvents: "none",
    position: "absolute",
    right: layout.space2,
    width: 16,
  },
  scrollButton: {
    alignItems: "center",
    backgroundColor: colors.popover,
    cursor: "default",
    display: "flex",
    justifyContent: "center",
    left: 0,
    paddingBlock: layout.space1,
    position: "absolute",
    right: 0,
    zIndex: 10,
  },
  scrollButtonDown: {
    bottom: 0,
  },
  scrollButtonUp: {
    top: 0,
  },
});

const Select = SelectPrimitive.Root;

type SelectProps<
  Value = unknown,
  Multiple extends boolean | undefined = boolean | undefined,
> = SelectPrimitive.Root.Props<Value, Multiple>;

type SelectGroupProps = Omit<SelectPrimitive.Group.Props, "className" | "style"> & {
  style?: StyleXStyles;
};

const SelectGroup = ({ style, ...props }: SelectGroupProps) => (
  <SelectPrimitive.Group
    data-slot="select-group"
    {...stylex.props(styles.group, style)}
    {...props}
  />
);

type SelectValueProps = Omit<SelectPrimitive.Value.Props, "className" | "style"> & {
  style?: StyleXStyles;
};

const SelectValue = ({ style, ...props }: SelectValueProps) => (
  <SelectPrimitive.Value
    data-slot="select-value"
    {...stylex.props(styles.value, style)}
    {...props}
  />
);

type SelectTriggerProps = Omit<SelectPrimitive.Trigger.Props, "className" | "style"> & {
  style?: StyleXStyles;
  size?: "sm" | "default";
  /** The chevron; lucide `ChevronDownIcon` at 16 px by default. */
  icon?: React.ReactNode;
};

const SelectTrigger = ({
  size = "default",
  icon,
  children,
  style,
  ...props
}: SelectTriggerProps) => {
  return (
    <SelectPrimitive.Trigger
      data-slot="select-trigger"
      data-size={size}
      {...stylex.props(
        styles.trigger,
        size === "sm" ? styles.triggerSm : styles.triggerDefault,
        style,
      )}
      {...props}
    >
      {children}
      <SelectPrimitive.Icon data-slot="select-icon" {...stylex.props(styles.triggerIcon)}>
        {icon ?? <ChevronDownIcon size={16} aria-hidden="true" />}
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  );
};

type SelectScrollUpButtonProps = Omit<
  React.ComponentProps<typeof SelectPrimitive.ScrollUpArrow>,
  "className" | "style"
> & {
  style?: StyleXStyles;
  icon?: React.ReactNode;
};

const SelectScrollUpButton = ({ style, icon, ...props }: SelectScrollUpButtonProps) => (
  <SelectPrimitive.ScrollUpArrow
    data-slot="select-scroll-up-button"
    {...stylex.props(styles.scrollButton, styles.scrollButtonUp, style)}
    {...props}
  >
    {icon ?? <ChevronUpIcon size={16} aria-hidden="true" />}
  </SelectPrimitive.ScrollUpArrow>
);

type SelectScrollDownButtonProps = Omit<
  React.ComponentProps<typeof SelectPrimitive.ScrollDownArrow>,
  "className" | "style"
> & {
  style?: StyleXStyles;
  icon?: React.ReactNode;
};

const SelectScrollDownButton = ({ style, icon, ...props }: SelectScrollDownButtonProps) => (
  <SelectPrimitive.ScrollDownArrow
    data-slot="select-scroll-down-button"
    {...stylex.props(styles.scrollButton, styles.scrollButtonDown, style)}
    {...props}
  >
    {icon ?? <ChevronDownIcon size={16} aria-hidden="true" />}
  </SelectPrimitive.ScrollDownArrow>
);

type SelectContentProps = Omit<SelectPrimitive.Popup.Props, "className" | "style"> &
  Pick<
    SelectPrimitive.Positioner.Props,
    "align" | "alignOffset" | "side" | "sideOffset" | "alignItemWithTrigger"
  > & {
    style?: StyleXStyles;
    /** Where the portal mounts; pass an element to keep a scoped theme's tokens. */
    container?: SelectPrimitive.Portal.Props["container"];
  };

const SelectContent = ({
  children,
  side = "bottom",
  sideOffset = 4,
  align = "center",
  alignOffset = 0,
  alignItemWithTrigger = true,
  style,
  container,
  ...props
}: SelectContentProps) => {
  const layer = usePopupLayer();
  return (
    <SelectPrimitive.Portal container={container}>
      <SelectPrimitive.Positioner
        side={side}
        sideOffset={sideOffset}
        align={align}
        alignOffset={alignOffset}
        alignItemWithTrigger={alignItemWithTrigger}
        {...stylex.props(styles.positioner, layer)}
      >
        <SelectPrimitive.Popup
          data-slot="select-content"
          {...stylex.props(popupStyles.surface, popupStyles.menuShape, styles.content, style)}
          {...props}
        >
          <SelectScrollUpButton />
          <SelectPrimitive.List {...stylex.props(styles.list)}>{children}</SelectPrimitive.List>
          <SelectScrollDownButton />
        </SelectPrimitive.Popup>
      </SelectPrimitive.Positioner>
    </SelectPrimitive.Portal>
  );
};

type SelectLabelProps = Omit<SelectPrimitive.GroupLabel.Props, "className" | "style"> & {
  style?: StyleXStyles;
};

const SelectLabel = ({ style, ...props }: SelectLabelProps) => (
  <SelectPrimitive.GroupLabel
    data-slot="select-label"
    {...stylex.props(popupStyles.optionLabel, style)}
    {...props}
  />
);

type SelectItemProps = Omit<SelectPrimitive.Item.Props, "className" | "style"> & {
  style?: StyleXStyles;
  /** The selected check mark; lucide `CheckIcon` at 16 px by default. */
  indicatorIcon?: React.ReactNode;
};

const SelectItem = ({ children, style, indicatorIcon, ...props }: SelectItemProps) => (
  <SelectPrimitive.Item
    data-slot="select-item"
    {...stylex.props(popupStyles.option, style)}
    {...props}
  >
    <SelectPrimitive.ItemText {...stylex.props(styles.itemText)}>
      {children}
    </SelectPrimitive.ItemText>
    <SelectPrimitive.ItemIndicator
      data-slot="select-item-indicator"
      {...stylex.props(styles.itemIndicator)}
    >
      {indicatorIcon ?? <CheckIcon size={16} aria-hidden="true" />}
    </SelectPrimitive.ItemIndicator>
  </SelectPrimitive.Item>
);

type SelectSeparatorProps = Omit<SelectPrimitive.Separator.Props, "className" | "style"> & {
  style?: StyleXStyles;
};

const SelectSeparator = ({ style, ...props }: SelectSeparatorProps) => (
  <SelectPrimitive.Separator
    data-slot="select-separator"
    {...stylex.props(popupStyles.separator, style)}
    {...props}
  />
);

export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
};

export type {
  SelectContentProps,
  SelectGroupProps,
  SelectItemProps,
  SelectLabelProps,
  SelectProps,
  SelectScrollDownButtonProps,
  SelectScrollUpButtonProps,
  SelectSeparatorProps,
  SelectTriggerProps,
  SelectValueProps,
};
