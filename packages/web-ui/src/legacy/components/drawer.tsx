import * as React from "react";

import { cn } from "../lib/utils";

type DrawerDirection = "right" | "bottom" | "left" | "top";

type DrawerContextValue = {
  onClose: () => void;
  direction: DrawerDirection;
  closing: boolean;
};

const DrawerContext = React.createContext<DrawerContextValue>({
  onClose: () => {},
  direction: "right",
  closing: false,
});

/* ── Root ── */

const ANIMATION_MS = 200;

type DrawerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  direction?: DrawerDirection;
  children: React.ReactNode;
};

function Drawer({ open, onOpenChange, direction = "right", children }: DrawerProps) {
  const [visible, setVisible] = React.useState(false);
  const [closing, setClosing] = React.useState(false);
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    if (open) {
      setClosing(false);
      setVisible(true);
    } else if (visible) {
      // Start close animation
      setClosing(true);
      timerRef.current = setTimeout(() => {
        setVisible(false);
        setClosing(false);
      }, ANIMATION_MS);
    }
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [open]);

  // Close on Escape
  React.useEffect(() => {
    if (!visible || closing) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onOpenChange(false);
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [visible, closing, onOpenChange]);

  // Prevent body scroll when open.
  // Release early (on closing=true) so any Dialog that opens concurrently
  // captures the correct pre-lock overflow value instead of "hidden".
  React.useEffect(() => {
    if (!visible || closing) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [visible, closing]);

  if (!visible) return null;

  return (
    <DrawerContext.Provider value={{ onClose: () => onOpenChange(false), direction, closing }}>
      {children}
    </DrawerContext.Provider>
  );
}

/* ── Overlay ── */

function DrawerOverlay({ className, onClick, ...props }: React.ComponentProps<"div">) {
  const { onClose, closing } = React.useContext(DrawerContext);
  return (
    <div
      data-slot="drawer-overlay"
      className={cn(
        "absolute inset-0 bg-black/60",
        closing
          ? "animate-[drawer-fade-out_200ms_ease-in_forwards]"
          : "animate-[drawer-fade-in_200ms_ease-out]",
        className,
      )}
      onClick={(e) => {
        onClose();
        onClick?.(e);
      }}
      {...props}
    />
  );
}

/* ── Content ── */

const openStyles: Record<DrawerDirection, string> = {
  right: "animate-[drawer-slide-right_250ms_ease-out]",
  left: "animate-[drawer-slide-left_250ms_ease-out]",
  bottom: "animate-[drawer-slide-bottom_250ms_ease-out]",
  top: "animate-[drawer-slide-top_250ms_ease-out]",
};

const closeStyles: Record<DrawerDirection, string> = {
  right: "animate-[drawer-slide-right-out_200ms_ease-in_forwards]",
  left: "animate-[drawer-slide-left-out_200ms_ease-in_forwards]",
  bottom: "animate-[drawer-slide-bottom-out_200ms_ease-in_forwards]",
  top: "animate-[drawer-slide-top-out_200ms_ease-in_forwards]",
};

const wrapperStyles: Record<DrawerDirection, string> = {
  right: "flex justify-end",
  left: "flex justify-start",
  bottom: "flex flex-col justify-end",
  top: "flex flex-col justify-start",
};

const directionStyles: Record<DrawerDirection, string> = {
  right: "h-full w-full max-w-sm border-l border-border",
  left: "h-full w-full max-w-sm border-r border-border",
  bottom: "w-full max-h-[85vh] border-t border-border rounded-t-2xl",
  top: "w-full max-h-[85vh] border-b border-border rounded-b-2xl",
};

function DrawerContent({ className, children, ...props }: React.ComponentProps<"div">) {
  const { direction, closing } = React.useContext(DrawerContext);
  return (
    <div data-slot="drawer-wrapper" className={cn("fixed inset-0 z-50", wrapperStyles[direction])}>
      <DrawerOverlay />
      <div
        data-slot="drawer-content"
        className={cn(
          "relative bg-surface shadow-xl overflow-y-auto",
          directionStyles[direction],
          closing ? closeStyles[direction] : openStyles[direction],
          className,
        )}
        {...props}
      >
        {direction === "bottom" && (
          <div className="sticky -top-5 z-10 h-7.5 w-full bg-surface flex items-end justify-center pb-2">
            <div className="w-10 h-1 rounded-full bg-border" />
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

/* ── Header / Footer / Title / Description ── */

function DrawerHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="drawer-header"
      className={cn("flex flex-col gap-0.5 p-4", className)}
      {...props}
    />
  );
}

function DrawerFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="drawer-footer"
      className={cn("mt-auto flex flex-col gap-2 p-4", className)}
      {...props}
    />
  );
}

function DrawerTitle({ className, ...props }: React.ComponentProps<"h2">) {
  return (
    <h2
      data-slot="drawer-title"
      className={cn("text-sm font-medium text-foreground", className)}
      {...props}
    />
  );
}

function DrawerDescription({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="drawer-description"
      className={cn("text-xs/relaxed text-muted-foreground", className)}
      {...props}
    />
  );
}

function DrawerClose({ className, onClick, ...props }: React.ComponentProps<"button">) {
  const { onClose } = React.useContext(DrawerContext);
  return (
    <button
      data-slot="drawer-close"
      type="button"
      onClick={(e) => {
        onClose();
        onClick?.(e);
      }}
      className={cn(className)}
      {...props}
    />
  );
}

export {
  Drawer,
  DrawerOverlay,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerFooter,
  DrawerTitle,
  DrawerDescription,
};
