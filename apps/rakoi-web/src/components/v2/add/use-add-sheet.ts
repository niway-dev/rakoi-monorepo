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

type AddSearch = { add?: 1; edit?: string };

/**
 * The add sheet lives in the address: `?add=1` on any signed-in screen, or
 * `?edit=<expense>` on a group. Closing never leaves an entry behind, as with
 * the people sheet: it goes back when the sheet was opened from the screen, and
 * replaces the URL when a link opened it.
 */
export function useAddSheet() {
  const router = useRouter();
  const navigate = useNavigate();
  const add = useSearch({ strict: false, select: (s) => Boolean((s as AddSearch).add) });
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
    open: add || Boolean(expenseId),
    /** The group on screen, if it is one. */
    groupId,
    /** Set while editing. */
    expenseId,
    show: () => go({ add: 1 }, false),
    edit: (id: string) => go({ edit: id }, false),
    close,
    /** Leaves the sheet for the group an expense was saved to. */
    finish: (savedTo: string) => {
      // Closed while saving: the screen is no longer the sheet's to move.
      if (!isOpen()) return;
      if (savedTo === groupId) return void close();
      void navigate({ to: "/groups/$groupId", params: { groupId: savedTo }, replace: true });
    },
  };
}
