import {
  createFileRoute,
  Outlet,
  redirect,
  useNavigate,
  useRouterState,
} from "@tanstack/react-router";
import { AppShell } from "@/components/v2/shell/app-shell";
import type { FriendsTab } from "@/components/v2/shell/types";
import { usesShell } from "@/components/v2/shell/uses-shell";
import { groupsQueryOptions } from "@/hooks/use-groups";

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
  loader: ({ context }) => context.queryClient.prefetchQuery(groupsQueryOptions()),
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const { session, theme } = Route.useRouteContext();
  const { friends } = Route.useSearch();
  const navigate = useNavigate();
  const inShell = useRouterState({ select: (state) => usesShell(state.matches) });

  if (!inShell) return <Outlet />;

  return (
    <AppShell
      user={{ name: session!.user.name, email: session!.user.email }}
      theme={theme}
      friends={friends}
      onFriendsChange={(next) =>
        navigate({
          to: ".",
          search: (previous) => ({ ...previous, friends: next }),
          // Closing must not leave an entry that reopens the sheet on Back.
          replace: next === undefined,
          resetScroll: false,
        })
      }
    >
      <Outlet />
    </AppShell>
  );
}
