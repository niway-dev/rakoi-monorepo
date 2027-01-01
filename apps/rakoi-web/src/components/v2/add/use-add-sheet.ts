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

/** Where what was saved can be seen. */
export type SavedTo = { groupId: string } | { screen: "wallet" | "bills" };

/**
 * The add sheet lives in the address: `?add=1` on any signed-in screen,
 * `?add=repeat` to start on a repeating one, or `?edit=<expense>` on a group. Closing never leaves an entry behind, as with
 * the people sheet: it goes back when the sheet was opened from the screen, and
 * replaces the URL when a link opened it.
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
  // An expense can only be edited over its own group.
  const expenseId = groupId ? edit : undefined;

  const go = (next: AddSearch, replace: boolean) =>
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

  return {
    open: Boolean(add) || Boolean(expenseId),
    /** Asked to start on a repeating one, as from the bills. */
    repeating: add === "repeat",
    /** The group on screen, if it is one. */
    groupId,
    /** Set while editing. */
    expenseId,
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
      // Entries show in the month view; bills are a tab of the wallet.
      const showsIt =
        savedTo.screen === "wallet" ? pathname === "/wallet" : pathname.startsWith("/wallet");
      if (showsIt) return void close();
      void navigate({
        to: savedTo.screen === "wallet" ? "/wallet" : "/wallet/bills",
        replace: true,
      });
    },
  };
}
