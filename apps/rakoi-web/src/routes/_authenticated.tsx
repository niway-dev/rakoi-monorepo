import {
  createFileRoute,
  Outlet,
  redirect,
  useNavigate,
  useRouter,
  useRouterState,
} from "@tanstack/react-router";
import { AppShell } from "@/components/v2/shell/app-shell";
import type { FriendsTab } from "@/components/v2/shell/types";
import { usesShell } from "@/components/v2/shell/uses-shell";
import { groupsQueryOptions } from "@/hooks/use-groups";

declare module "@tanstack/react-router" {
  interface HistoryState {
    /** The Friends sheet was opened from the entry before this one. */
    friendsSheet?: boolean;
  }
}

export const Route = createFileRoute("/_authenticated")({
  // `?friends=` opens the Friends sheet over any signed-in screen.
  validateSearch: (search: Record<string, unknown>): { friends?: FriendsTab } => ({
    friends:
      search.friends === "list" || search.friends === "requests" ? search.friends : undefined,
  }),
  beforeLoad: async (ctx) => {
    const { isAuthenticated } = ctx.context;

    if (!isAuthenticated) {
      throw redirect({
        to: "/auth/login",
        search: { redirect: ctx.location.href },
      });
    }
  },
  // The sidebar lists the groups on every screen. A failure is left to it to report.
  // This runs on entering the layout, not between the screens inside it.
  loader: ({ context }) => context.queryClient.prefetchQuery(groupsQueryOptions()),
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const { session, theme } = Route.useRouteContext();
  const { friends } = Route.useSearch();
  const navigate = useNavigate();
  const router = useRouter();
  const openedHere = useRouterState({
    select: (state) => Boolean(state.location.state.friendsSheet),
  });
  const inShell = useRouterState({ select: (state) => usesShell(state.matches) });

  if (!inShell) return <Outlet />;

  return (
    <AppShell
      user={{ name: session!.user.name, email: session!.user.email }}
      theme={theme}
      friends={friends}
      onFriendsChange={(next) => {
        // Closing returns to the entry the sheet was opened from, so Back needs
        // no extra press. A sheet reached by its address has no such entry.
        if (!next && openedHere) return router.history.back();
        navigate({
          to: ".",
          search: (previous) => ({ ...previous, friends: next }),
          state: next ? { friendsSheet: true } : {},
          // Closing must not leave an entry that reopens the sheet on Back.
          replace: !next,
          resetScroll: false,
        });
      }}
    >
      <Outlet />
    </AppShell>
  );
}
