import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { GroupsShellContext, type GroupsShellContextValue } from "./use-groups-shell";

const MOBILE_BREAKPOINT = 768;

function useIsMobile(): boolean {
  const [isMobile, setIsMobile] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`).matches;
  });
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`);
    const onChange = () => setIsMobile(mql.matches);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);
  return isMobile;
}

export type GroupsShellProps = {
  sidebar: ReactNode;
  content: ReactNode;
};

export function GroupsShell({ sidebar, content }: GroupsShellProps) {
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(true);

  const close = useCallback(() => setOpen(false), []);
  const openSidebar = useCallback(() => setOpen(true), []);

  const value = useMemo<GroupsShellContextValue>(
    () => ({ isMobile, open, close, openSidebar }),
    [isMobile, open, close, openSidebar],
  );

  if (isMobile) {
    return (
      <GroupsShellContext.Provider value={value}>
        {open && (
          <div className="fixed inset-x-0 top-[var(--app-header-height)] bottom-0 z-40 flex flex-col bg-bg overflow-y-auto">
            {sidebar}
          </div>
        )}
        <div className="h-[calc(100dvh-var(--app-header-height))] overflow-y-auto w-full">
          {content}
        </div>
      </GroupsShellContext.Provider>
    );
  }

  return (
    <GroupsShellContext.Provider value={value}>
      <div className="flex h-[calc(100dvh-var(--app-header-height,0px))] w-full">
        <aside className="w-[360px] shrink-0 border-r border-border bg-bg flex flex-col overflow-hidden">
          {sidebar}
        </aside>
        <div className="flex-1 overflow-y-auto bg-bg-deep">{content}</div>
      </div>
    </GroupsShellContext.Provider>
  );
}
