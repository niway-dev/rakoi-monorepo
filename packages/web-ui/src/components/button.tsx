import type { VariantProps } from "class-variance-authority";

import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva } from "class-variance-authority";

import { cn } from "../lib/utils";

const buttonVariants = cva(
  // Base — shared across all variants
  "inline-flex items-center justify-center whitespace-nowrap shrink-0 select-none outline-none rounded-lg border border-transparent font-body font-bold transition-all duration-150 cursor-pointer disabled:pointer-events-none disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-accent/50 hover:brightness-110 hover:-translate-y-px [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        // Primary — gradient cyan fill, dark text
        default:
          "bg-gradient-to-br from-accent to-accent-light text-bg shadow-[0_4px_16px_oklch(0.80_0.13_212_/_10%)]",

        // Secondary — ghost cyan (+ Create Group, + Add Expense)
        secondary: "bg-accent-muted text-accent border-accent-border",

        // Outline — neutral tertiary (Sign In, View Balances, → Join)
        outline: "bg-transparent text-fg border-border hover:bg-surface-hover",

        // Ghost — for icon buttons, nav items
        ghost: "bg-transparent text-fg-secondary hover:bg-surface-hover hover:text-fg",

        // Positive — Mark Paid ✓
        positive: "bg-positive-muted text-positive border-positive-border",

        // Destructive
        destructive: "bg-negative-muted text-negative border-negative-border",

        // Link
        link: "text-accent underline-offset-4 hover:underline hover:brightness-100 hover:translate-y-0",
      },
      size: {
        default: "h-9 gap-1.5 px-4 text-sm",
        xs: "h-6 gap-1 rounded-md px-2 text-xs [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7 gap-1 rounded-md px-3 text-xs [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-11 gap-2 px-6 text-sm",
        icon: "size-9 rounded-lg",
        "icon-xs": "size-6 rounded-md [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-7 rounded-md",
        "icon-lg": "size-10 rounded-lg",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
