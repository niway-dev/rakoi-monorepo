import {
  useNavigate,
  useParams,
  useRouter,
  useRouterState,
  useSearch,
} from "@tanstack/react-router";

declare module "@tanstack/react-router" {
  interface HistoryState {
    /** The add sheet was opened here, so closing it can go back. */
    addSheet?: boolean;
  }
}

type AddSearch = { add?: 1 | "repeat"; edit?: string };

/** Where what was saved can be seen; `month`, when it left the one on screen. */
export type SavedTo = { groupId: string } | { screen: "wallet" | "bills"; month?: string };

/**
 * The add sheet lives in the address: `?add=1` on any signed-in screen,
 * `?add=repeat` to start on a repeating one, or `?edit=<id>` for an expense on
 * its group, an entry on the wallet's month and a bill on its recurring tab.
 * Closing never leaves an entry behind, as with the people sheet: it goes back
 * when the sheet was opened from the screen, and replaces the URL when a link
 * opened it.
 */
export function useAddSheet() {
  const router = useRouter();
  const navigate = useNavigate();
  const add = useSearch({ strict: false, select: (s) => (s as AddSearch).add });
  const edit = useSearch({ strict: false, select: (s) => (s as AddSearch).edit });
  const groupId = useParams({
    strict: false,
    select: (params) => (params as { groupId?: string }).groupId,
  });
  const openedHere = useRouterState({ select: (s) => Boolean(s.location.state.addSheet) });
  // An expense can only be edited over its own group, and what is the wallet's
  // over the tab that lists it.
  const walletTab = useRouterState({
    select: (s) => {
      if (s.location.pathname.replace(/\/$/, "") !== "/wallet") return undefined;
      return (s.location.search as { tab?: string }).tab === "recurring" ? "recurring" : "month";
    },
  });
  const expenseId = groupId ? edit : undefined;
  const entryId = walletTab === "month" ? edit : undefined;
  const billId = walletTab === "recurring" ? edit : undefined;

  const go = (next: AddSearch & { month?: string }, replace: boolean) =>
    void navigate({
      to: ".",
      search: ((previous: Record<string, unknown>) => ({
        ...previous,
        add: undefined,
        edit: undefined,
        // One sheet at a time.
        ...(!replace && { panel: undefined, friends: undefined }),
        ...next,
      })) as never,
      state: replace ? {} : { addSheet: true },
      replace,
      resetScroll: false,
    });

  const isOpen = () => {
    const search = router.state.location.search as AddSearch;
    return Boolean(search.add || search.edit);
  };
  const close = () => (openedHere ? router.history.back() : go({}, true));
  /** Closes onto another month, in place of the one the sheet was over. */
  const closeOnto = (month: string) => {
    if (!openedHere) return go({ month }, true);
    // Back first, so that Back from the new month skips the one left behind.
    const unsubscribe = router.history.subscribe(() => {
      unsubscribe();
      queueMicrotask(() => go({ month }, true));
    });
    router.history.back();
  };

  return {
    open: Boolean(add) || Boolean(expenseId) || Boolean(entryId) || Boolean(billId),
    /** Asked to start on a repeating one, as from the bills. */
    repeating: add === "repeat",
    /** The group on screen, if it is one. */
    groupId,
    /** Set while editing an expense. */
    expenseId,
    /** Set while editing a wallet entry. */
    entryId,
    /** Set while editing a recurring bill. */
    billId,
    show: () => go({ add: 1 }, false),
    showRepeating: () => go({ add: "repeat" }, false),
    edit: (id: string) => go({ edit: id }, false),
    close,
    /** Leaves the sheet for the screen that shows what was saved. */
    finish: (savedTo: SavedTo) => {
      // Closed while saving: the screen is no longer the sheet's to move.
      if (!isOpen()) return;
      if ("groupId" in savedTo) {
        if (savedTo.groupId === groupId) return void close();
        return void navigate({
          to: "/groups/$groupId",
          params: { groupId: savedTo.groupId },
          replace: true,
        });
      }
      const pathname = router.state.location.pathname.replace(/\/$/, "");
      const { tab } = router.state.location.search as { tab?: string };
      // Only the month lists entries: the recurring tab shares its path and does
      // not. A bill shows on both, on the month among its bills, so one added
      // there stays there.
      const showsIt =
        savedTo.screen === "wallet"
          ? pathname === "/wallet" && tab !== "recurring"
          : pathname.startsWith("/wallet");
      if (showsIt) {
        return void (savedTo.month ? closeOnto(savedTo.month) : close());
      }
      // The new screen takes the sheet's place, so Back skips the sheet.
      void navigate({
        to: "/wallet",
        search: (savedTo.screen === "bills"
          ? { tab: "recurring" }
          : { month: savedTo.month }) as never,
        replace: true,
      });
    },
  };
}
