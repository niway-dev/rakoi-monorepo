import { Input as InputPrimitive } from "@base-ui/react/input";
import * as React from "react";

import { cn } from "../lib/utils";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        "border-border bg-transparent text-fg placeholder:text-fg-muted focus-visible:border-accent focus-visible:ring-1 focus-visible:ring-accent/50 aria-invalid:border-negative aria-invalid:ring-1 aria-invalid:ring-negative/20 h-8 rounded-md border pl-2.5 pr-2.5 py-1 text-xs transition-colors w-full min-w-0 outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-xs file:font-medium file:text-fg disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
