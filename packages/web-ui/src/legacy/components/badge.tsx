import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "../lib/utils";

const badgeVariants = cva(
  "h-5 gap-1 rounded-md border px-2 py-0.5 text-xs font-medium transition-colors inline-flex items-center justify-center w-fit whitespace-nowrap shrink-0 [&>svg]:size-3 [&>svg]:pointer-events-none",
  {
    variants: {
      variant: {
        // Neutral default
        default: "bg-surface-raised border-border text-fg-secondary",
        // Cyan accent — split type badges, active states
        accent: "bg-accent-muted border-accent-border text-accent",
        // Positive — balance owed to you
        positive: "bg-positive-muted border-positive-border text-positive",
        // Negative — balance you owe
        negative: "bg-negative-muted border-negative-border text-negative",
        // Gold — monetary totals, coin/value indicators
        gold: "bg-gold-muted border-gold-border text-gold-400",
        // Outline — neutral tertiary
        outline: "bg-transparent border-border text-fg",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

function Badge({
  className,
  variant = "default",
  render,
  ...props
}: useRender.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(badgeVariants({ className, variant })),
      },
      props,
    ),
    render,
    state: {
      slot: "badge",
      variant,
    },
  });
}

export { Badge, badgeVariants };
