import { createContext, useContext } from "react";

export type GroupsShellContextValue = {
  isMobile: boolean;
  open: boolean;
  close: () => void;
  openSidebar: () => void;
};

export const GroupsShellContext = createContext<GroupsShellContextValue | null>(null);

export function useGroupsShell(): GroupsShellContextValue {
  const ctx = useContext(GroupsShellContext);
  if (!ctx) throw new Error("useGroupsShell must be used inside <GroupsShell>");
  return ctx;
}
