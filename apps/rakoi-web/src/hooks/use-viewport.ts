import { useSyncExternalStore } from "react";

export const VIEWPORTS = {
  mobile: 0,
  desktop: 768,
} as const;

export type ViewportKey = keyof typeof VIEWPORTS;

const QUERY = `(min-width: ${VIEWPORTS.desktop}px)`;

function subscribe(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const mql = window.matchMedia(QUERY);
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

function getSnapshot(): ViewportKey {
  if (typeof window === "undefined") return "mobile";
  return window.matchMedia(QUERY).matches ? "desktop" : "mobile";
}

function getServerSnapshot(): null {
  return null;
}

/**
 * Returns the current viewport key derived from the configured `VIEWPORTS`
 * thresholds. Returns `null` during SSR / before the first client commit so
 * the consumer can render a placeholder instead of guessing the wrong layout.
 */
export function useViewport(): ViewportKey | null {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
