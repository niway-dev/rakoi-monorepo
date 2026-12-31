import { useNavigate, useRouter, useRouterState, useSearch } from "@tanstack/react-router";

declare module "@tanstack/react-router" {
  interface HistoryState {
    /** The people sheet was opened here, so closing it can go back. */
    peopleSheet?: boolean;
  }
}

/**
 * The people and settings sheet lives in `?panel=people`, so a link can open it.
 * Closing never leaves an entry behind: it goes back when the sheet was opened
 * from this screen, and replaces the URL when it was opened by a link.
 */
export function usePeoplePanel() {
  const router = useRouter();
  const navigate = useNavigate();
  const open = useSearch({
    strict: false,
    select: (search) => (search as { panel?: string }).panel === "people",
  });
  const openedHere = useRouterState({ select: (s) => Boolean(s.location.state.peopleSheet) });

  const go = (next: boolean) =>
    void navigate({
      to: ".",
      search: ((previous: Record<string, unknown>) => ({
        ...previous,
        panel: next ? "people" : undefined,
      })) as never,
      state: next ? { peopleSheet: true } : {},
      replace: !next,
      resetScroll: false,
    });

  return {
    open,
    show: () => go(true),
    close: () => (openedHere ? router.history.back() : go(false)),
  };
}
