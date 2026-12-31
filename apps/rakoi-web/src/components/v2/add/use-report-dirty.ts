import { useEffect } from "react";

/** Tells the sheet whether closing now would lose something. Unmounting loses nothing more. */
export function useReportDirty(dirty: boolean, report: ((dirty: boolean) => void) | undefined) {
  useEffect(() => {
    report?.(dirty);
    return () => report?.(false);
  }, [dirty, report]);
}
