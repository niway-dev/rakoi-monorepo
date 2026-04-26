import { useState, useCallback } from "react";

export type ViewMode = "detailed" | "optimized";

const STORAGE_PREFIX = "rakoi:settlements-view:";

export function useViewMode(groupId: string): [ViewMode, (next: ViewMode) => void] {
  const key = `${STORAGE_PREFIX}${groupId}`;
  const [mode, setMode] = useState<ViewMode>(() => {
    if (typeof window === "undefined") return "detailed";
    const stored = window.localStorage.getItem(key);
    return stored === "optimized" ? "optimized" : "detailed";
  });

  const update = useCallback(
    (next: ViewMode) => {
      setMode(next);
      if (typeof window !== "undefined") window.localStorage.setItem(key, next);
    },
    [key],
  );

  return [mode, update];
}
