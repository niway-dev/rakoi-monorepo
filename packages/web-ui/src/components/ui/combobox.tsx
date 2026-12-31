"use client";

/*
 * Derived from shadcn/ui (MIT, Copyright (c) 2023 shadcn) and
 * shadcn-labs/shadcn-cssinjs (MIT, Copyright (c) 2026 Shadcn Labs).
 * License texts: https://github.com/niway-dev/niway-ui/blob/main/NOTICE
 *
 * A text field that filters a list, single or multiple choice (chips). The
 * input takes its accessible name from a `<label htmlFor>`, a `<Field.Label>`
 * in the same `Field` or `aria-label`.
 *
 * The open button moves focus to the input. While the list is open Base UI
 * marks the rest of the page `aria-hidden`, the button included, and on touch
 * (or a click without a press) it would otherwise leave focus on it.
 */

import { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox";
import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import { CheckIcon, ChevronDownIcon, XIcon } from "lucide-react";
import * as React from "react";

import { colors, layout, motion, radius, shadows, typography } from "@rakoi/web-ui/lib/tokens.stylex";
import { fieldControlStyles } from "@rakoi/web-ui/lib/field-control";
import { popupStyles, usePopupLayer } from "@rakoi/web-ui/lib/popup";
/* niway-ui combobox @ 0fed0294de16 */

const styles = stylex.create({
  group: {
    // A read-only value cannot be cleared, so the clear button goes.
    "--combobox-clear-display": {
      "[data-readonly]": "none",
      default: "inline-flex",
    },
    display: "flex",
    position: "relative",
    width: "100%",
  },
  input: {
    height: layout.controlHeight,
    paddingBlock: 0,
    paddingInlineStart: layout.space3,
    textOverflow: "ellipsis",
  },
  inputOneButton: { paddingInlineEnd: 32 },
  inputTwoButtons: { paddingInlineEnd: 56 },
  inputNoButton: { paddingInlineEnd: layout.space3 },
  buttons: {
    alignItems: "center",
    bottom: 0,
    display: "flex",
    insetInlineEnd: layout.space1,
    position: "absolute",
    top: 0,
  },
  iconButton: {
    alignItems: "center",
    backgroundColor: {
      ":hover": {
        ":disabled": "transparent",
        default: colors.accent,
      },
      default: "transparent",
    },
    borderRadius: radius.sm,
    borderStyle: "none",
    color: colors.mutedForeground,
    cursor: {
      ":disabled": "not-allowed",
      "[data-disabled]": "not-allowed",
      default: "pointer",
    },
    display: "inline-flex",
    flexShrink: 0,
    height: 24,
    justifyContent: "center",
    opacity: {
      ":disabled": 0.5,
      default: 1,
    },
    outlineColor: colors.ring,
    outlineStyle: {
      ":focus-visible": "solid",
      default: "none",
    },
    outlineWidth: 2,
    padding: 0,
    width: 24,
  },
  clear: {
    display: "var(--combobox-clear-display, inline-flex)",
  },
  positioner: {
    isolation: "isolate",
    outline: "none",
  },
  content: {
    display: "flex",
    flexDirection: "column",
    maxHeight: "min(var(--available-height), 20rem)",
    minWidth: "9rem",
    opacity: {
      "[data-ending-style]": 0,
      "[data-starting-style]": 0,
      default: 1,
    },
    overflow: "hidden",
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
    padding: {
      ":empty": 0,
      default: layout.space1,
    },
    scrollPaddingBlock: layout.space1,
  },
  itemGroup: {
    scrollMarginBlock: layout.space1,
  },
  itemIndicator: {
    alignItems: "center",
    color: colors.optionIndicator,
    display: "flex",
    height: 16,
    insetInlineEnd: layout.space2,
    justifyContent: "center",
    pointerEvents: "none",
    position: "absolute",
    width: 16,
  },
  // Base UI keeps Empty mounted and fills it only when nothing matches.
  empty: {
    color: colors.mutedForeground,
    fontSize: 13,
    lineHeight: "20px",
    paddingBlock: {
      ":empty": 0,
      default: layout.space4,
    },
    textAlign: "center",
  },
  // The box has no state attributes of its own: it reads the input inside with
  // `:has`. The invalid rules nest `:hover` and `:focus-within` to beat both;
  // the `:where()` keeps the disabled check from making the plain hover rule
  // stronger than them.
  chips: {
    alignItems: "center",
    backgroundColor: {
      ":has(input:disabled)": `color-mix(in oklab, ${colors.muted} 50%, ${colors.background})`,
      ":has(input[readonly])": `color-mix(in oklab, ${colors.muted} 50%, ${colors.background})`,
      default: colors.fieldBackground,
    },
    borderColor: {
      ":focus-within": colors.ring,
      ":has([data-invalid])": {
        ":focus-within": colors.destructive,
        ":hover": colors.destructive,
        default: colors.destructive,
      },
      ':has([aria-invalid="true"])': {
        ":focus-within": colors.destructive,
        ":hover": colors.destructive,
        default: colors.destructive,
      },
      ":hover:where(:not(:has(input:disabled)))": colors.ring,
      default: colors.input,
    },
    borderRadius: radius.field,
    borderStyle: "solid",
    borderWidth: {
      default: layout.fieldBorderWidth,
      "@media (forced-colors: active)": layout.forcedFieldBorderWidth,
    },
    boxShadow: {
      ":focus-within": shadows.fieldFocus,
      ":has([data-invalid])": {
        ":focus-within": shadows.fieldInvalidFocus,
        default: shadows.fieldInvalid,
      },
      ':has([aria-invalid="true"])': {
        ":focus-within": shadows.fieldInvalidFocus,
        default: shadows.fieldInvalid,
      },
      default: shadows.field,
    },
    boxSizing: "border-box",
    cursor: {
      ":has(input:disabled)": "not-allowed",
      ":has(input[readonly])": "default",
      default: "text",
    },
    display: "flex",
    flexWrap: "wrap",
    gap: layout.space1,
    minHeight: layout.controlHeight,
    opacity: {
      ":has(input:disabled)": 0.5,
      default: 1,
    },
    // Forced colors removes the shadow that shows focus. The width is 0 unless a theme sets it.
    // Only that mode gets longhands, so a consumer's `outline` override still applies elsewhere.
    outlineColor: { default: null, "@media (forced-colors: active)": "Highlight" },
    outlineOffset: { default: null, "@media (forced-colors: active)": 2 },
    outlineStyle: {
      default: null,
      "@media (forced-colors: active)": { ":focus-within": "solid", default: null },
    },
    outlineWidth: { default: null, "@media (forced-colors: active)": layout.forcedFocusWidth },
    paddingBlock: 3,
    paddingInline: layout.space2,
    width: "100%",
  },
  chip: {
    "--combobox-chip-remove-display": {
      "[data-readonly]": "none",
      default: "inline-flex",
    },
    alignItems: "center",
    backgroundColor: colors.chipBackground,
    borderColor: colors.border,
    borderRadius: radius.sm,
    borderStyle: "solid",
    borderWidth: layout.chipBorderWidth,
    color: colors.chipForeground,
    display: "inline-flex",
    fontFamily: typography.fontSans,
    fontSize: 12,
    gap: 2,
    lineHeight: "16px",
    maxWidth: "100%",
    minHeight: 24,
    minWidth: 0,
    outlineColor: colors.ring,
    outlineStyle: {
      ":focus-within": "solid",
      default: "none",
    },
    outlineWidth: 2,
    // A long value wraps inside the chip instead of spilling out of the box.
    overflowWrap: "anywhere",
    paddingBlock: 2,
    paddingInlineEnd: {
      "[data-readonly]": layout.space2,
      default: 2,
    },
    paddingInlineStart: layout.space2,
  },
  chipRemove: {
    color: {
      ":hover": {
        // A disabled button keeps the chip's own fill behind it.
        ":disabled": colors.chipForeground,
        default: colors.accentForeground,
      },
      default: colors.chipForeground,
    },
    display: "var(--combobox-chip-remove-display, inline-flex)",
    height: 20,
    // A disabled box is already faded; fading the button again would hide it.
    opacity: 1,
    width: 20,
  },
  chipsInput: {
    "::placeholder": {
      color: colors.mutedForeground,
      opacity: 1,
    },
    backgroundColor: "transparent",
    borderStyle: "none",
    color: {
      ":disabled": colors.mutedForeground,
      "[readonly]": colors.mutedForeground,
      default: colors.foreground,
    },
    cursor: {
      ":disabled": "not-allowed",
      "[readonly]": "default",
      default: "text",
    },
    flex: 1,
    fontFamily: typography.fontSans,
    fontSize: 13,
    height: 24,
    minWidth: "5rem",
    outline: "none",
    padding: 0,
  },
});

const Combobox = ComboboxPrimitive.Root;

type ComboboxProps<
  Value = unknown,
  Multiple extends boolean | undefined = false,
> = ComboboxPrimitive.Root.Props<Value, Multiple>;

const ComboboxValue = ComboboxPrimitive.Value;

const ComboboxCollection = ComboboxPrimitive.Collection;

/** Unstyled, for a custom trigger: `<ComboboxTrigger render={<Button />} />`. */
const ComboboxTrigger = (props: ComboboxPrimitive.Trigger.Props) => (
  <ComboboxPrimitive.Trigger data-slot="combobox-trigger" {...props} />
);

type ComboboxClearProps = Omit<ComboboxPrimitive.Clear.Props, "className" | "style"> & {
  style?: StyleXStyles;
};

const ComboboxClear = ({ style, children, ...props }: ComboboxClearProps) => (
  <ComboboxPrimitive.Clear
    data-slot="combobox-clear"
    aria-label="Clear selection"
    {...stylex.props(styles.iconButton, styles.clear, style)}
    {...props}
  >
    {children ?? <XIcon size={16} aria-hidden="true" />}
  </ComboboxPrimitive.Clear>
);

const focusInput = (event: React.MouseEvent<HTMLElement>) =>
  event.currentTarget
    .closest('[data-slot="combobox-input-group"]')
    ?.querySelector<HTMLElement>('[data-slot="combobox-input"]')
    ?.focus();

type ComboboxInputProps = Omit<ComboboxPrimitive.Input.Props, "className" | "style"> & {
  /** Overrides for the input. */
  style?: StyleXStyles;
  /** Overrides for the box around the input and its buttons, for example its width. */
  groupStyle?: StyleXStyles;
  /** The button that opens the list. */
  showTrigger?: boolean;
  /** A button that empties the field; it shows while there is a value. */
  showClear?: boolean;
  /** The accessible name of the open button, for a screen in another language. */
  triggerLabel?: string;
  /** The accessible name of the clear button. */
  clearLabel?: string;
  /** Extra content inside the box, after the input. */
  children?: React.ReactNode;
};

const ComboboxInput = ({
  style,
  groupStyle,
  showTrigger = true,
  showClear = false,
  triggerLabel = "Show options",
  clearLabel = "Clear selection",
  children,
  ...props
}: ComboboxInputProps) => (
  <ComboboxPrimitive.InputGroup
    data-slot="combobox-input-group"
    {...stylex.props(styles.group, groupStyle)}
  >
    <ComboboxPrimitive.Input
      data-slot="combobox-input"
      {...stylex.props(
        fieldControlStyles.control,
        styles.input,
        showTrigger && showClear
          ? styles.inputTwoButtons
          : showTrigger || showClear
            ? styles.inputOneButton
            : styles.inputNoButton,
        style,
      )}
      {...props}
    />
    {children}
    <span {...stylex.props(styles.buttons)}>
      {showClear && <ComboboxClear aria-label={clearLabel} disabled={props.disabled} />}
      {showTrigger && (
        <ComboboxPrimitive.Trigger
          data-slot="combobox-trigger"
          aria-label={triggerLabel}
          // Inside a Field, Base UI labels this button with the field's label,
          // which would give it the input's name and hide `triggerLabel`.
          aria-labelledby={undefined}
          disabled={props.disabled}
          // Keeps focus where it is until the click moves it to the input.
          onMouseDown={(event) => event.preventDefault()}
          onClick={focusInput}
          {...stylex.props(styles.iconButton)}
        >
          <ChevronDownIcon size={16} aria-hidden="true" />
        </ComboboxPrimitive.Trigger>
      )}
    </span>
  </ComboboxPrimitive.InputGroup>
);

type ComboboxContentProps = Omit<ComboboxPrimitive.Popup.Props, "className" | "style"> &
  Pick<
    ComboboxPrimitive.Positioner.Props,
    "align" | "alignOffset" | "anchor" | "side" | "sideOffset"
  > & {
    style?: StyleXStyles;
    /** Where the portal mounts; pass an element to keep a scoped theme's tokens. */
    container?: ComboboxPrimitive.Portal.Props["container"];
  };

const ComboboxContent = ({
  side = "bottom",
  sideOffset = 4,
  align = "start",
  alignOffset = 0,
  anchor,
  container,
  style,
  children,
  ...props
}: ComboboxContentProps) => {
  const layer = usePopupLayer();
  return (
    <ComboboxPrimitive.Portal container={container}>
      <ComboboxPrimitive.Positioner
        align={align}
        alignOffset={alignOffset}
        anchor={anchor}
        side={side}
        sideOffset={sideOffset}
        {...stylex.props(styles.positioner, layer)}
      >
        <ComboboxPrimitive.Popup
          data-slot="combobox-content"
          {...stylex.props(popupStyles.surface, popupStyles.menuShape, styles.content, style)}
          {...props}
        >
          {children}
        </ComboboxPrimitive.Popup>
      </ComboboxPrimitive.Positioner>
    </ComboboxPrimitive.Portal>
  );
};

type ComboboxListProps = Omit<ComboboxPrimitive.List.Props, "className" | "style"> & {
  style?: StyleXStyles;
};

const ComboboxList = ({ style, ...props }: ComboboxListProps) => (
  <ComboboxPrimitive.List
    data-slot="combobox-list"
    {...stylex.props(styles.list, style)}
    {...props}
  />
);

type ComboboxItemProps = Omit<ComboboxPrimitive.Item.Props, "className" | "style"> & {
  style?: StyleXStyles;
  /** The selected check mark; lucide `CheckIcon` at 16 px by default. */
  indicatorIcon?: React.ReactNode;
};

const ComboboxItem = ({ style, indicatorIcon, children, ...props }: ComboboxItemProps) => (
  <ComboboxPrimitive.Item
    data-slot="combobox-item"
    {...stylex.props(popupStyles.option, style)}
    {...props}
  >
    {children}
    <ComboboxPrimitive.ItemIndicator
      data-slot="combobox-item-indicator"
      {...stylex.props(styles.itemIndicator)}
    >
      {indicatorIcon ?? <CheckIcon size={16} aria-hidden="true" />}
    </ComboboxPrimitive.ItemIndicator>
  </ComboboxPrimitive.Item>
);

type ComboboxGroupProps = Omit<ComboboxPrimitive.Group.Props, "className" | "style"> & {
  style?: StyleXStyles;
};

const ComboboxGroup = ({ style, ...props }: ComboboxGroupProps) => (
  <ComboboxPrimitive.Group
    data-slot="combobox-group"
    {...stylex.props(styles.itemGroup, style)}
    {...props}
  />
);

type ComboboxLabelProps = Omit<ComboboxPrimitive.GroupLabel.Props, "className" | "style"> & {
  style?: StyleXStyles;
};

/** The heading of a group of items. */
const ComboboxLabel = ({ style, ...props }: ComboboxLabelProps) => (
  <ComboboxPrimitive.GroupLabel
    data-slot="combobox-label"
    {...stylex.props(popupStyles.optionLabel, style)}
    {...props}
  />
);

type ComboboxSeparatorProps = Omit<ComboboxPrimitive.Separator.Props, "className" | "style"> & {
  style?: StyleXStyles;
};

const ComboboxSeparator = ({ style, ...props }: ComboboxSeparatorProps) => (
  <ComboboxPrimitive.Separator
    data-slot="combobox-separator"
    {...stylex.props(popupStyles.separator, style)}
    {...props}
  />
);

type ComboboxEmptyProps = Omit<ComboboxPrimitive.Empty.Props, "className" | "style"> & {
  style?: StyleXStyles;
};

const ComboboxEmpty = ({ style, ...props }: ComboboxEmptyProps) => (
  <ComboboxPrimitive.Empty
    data-slot="combobox-empty"
    {...stylex.props(styles.empty, style)}
    {...props}
  />
);

/** A ref for a `ComboboxChips` box, to anchor `ComboboxContent` to it. */
const useComboboxAnchor = () => React.useRef<HTMLDivElement | null>(null);

type ComboboxChipsProps = Omit<ComboboxPrimitive.Chips.Props, "className" | "style"> & {
  style?: StyleXStyles;
  ref?: React.Ref<HTMLDivElement>;
};

const ComboboxChips = ({ style, ...props }: ComboboxChipsProps) => (
  <ComboboxPrimitive.Chips
    data-slot="combobox-chips"
    {...stylex.props(styles.chips, style)}
    {...props}
  />
);

type ComboboxChipProps = Omit<ComboboxPrimitive.Chip.Props, "children" | "className" | "style"> & {
  style?: StyleXStyles;
} & (
    | {
        children: string;
        /** The accessible name of the remove button; "Remove {children}" by default. */
        removeLabel?: string;
      }
    | {
        children?: React.ReactNode;
        /** Required when the content is not plain text. Name the value: "Remove Ada". */
        removeLabel: string;
      }
  );

const ComboboxChip = ({ style, removeLabel, children, ...props }: ComboboxChipProps) => (
  <ComboboxPrimitive.Chip
    data-slot="combobox-chip"
    {...stylex.props(styles.chip, style)}
    {...props}
  >
    {children}
    <ComboboxPrimitive.ChipRemove
      data-slot="combobox-chip-remove"
      aria-label={removeLabel ?? `Remove ${String(children)}`}
      {...stylex.props(styles.iconButton, styles.chipRemove)}
    >
      <XIcon size={12} aria-hidden="true" />
    </ComboboxPrimitive.ChipRemove>
  </ComboboxPrimitive.Chip>
);

type ComboboxChipsInputProps = Omit<ComboboxPrimitive.Input.Props, "className" | "style"> & {
  style?: StyleXStyles;
};

const ComboboxChipsInput = ({ style, ...props }: ComboboxChipsInputProps) => (
  <ComboboxPrimitive.Input
    data-slot="combobox-chips-input"
    {...stylex.props(styles.chipsInput, style)}
    {...props}
  />
);

export {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxClear,
  ComboboxCollection,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
  ComboboxSeparator,
  ComboboxTrigger,
  ComboboxValue,
  useComboboxAnchor,
};

export type {
  ComboboxChipProps,
  ComboboxChipsInputProps,
  ComboboxChipsProps,
  ComboboxClearProps,
  ComboboxContentProps,
  ComboboxEmptyProps,
  ComboboxGroupProps,
  ComboboxInputProps,
  ComboboxItemProps,
  ComboboxLabelProps,
  ComboboxListProps,
  ComboboxProps,
  ComboboxSeparatorProps,
};
