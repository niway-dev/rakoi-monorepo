import * as React from "react";

import { cn } from "../lib/utils";

const Textarea = React.forwardRef<HTMLTextAreaElement, React.ComponentProps<"textarea">>(
  ({ className, ...props }, ref) => {
    return (
      <textarea
        ref={ref}
        data-slot="textarea"
        className={cn(
          "border-border bg-transparent text-fg placeholder:text-fg-muted focus-visible:border-accent focus-visible:ring-1 focus-visible:ring-accent/50 aria-invalid:border-negative aria-invalid:ring-1 aria-invalid:ring-negative/20 flex min-h-[60px] w-full rounded-md border px-2.5 py-1 text-xs transition-colors w-full min-w-0 outline-none disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 resize-none",
          className,
        )}
        {...props}
      />
    );
  },
);

Textarea.displayName = "Textarea";

export { Textarea };
