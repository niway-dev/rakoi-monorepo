import { createFileRoute, Link } from "@tanstack/react-router";
import { Button, Card, CardContent, Skeleton } from "@rakoi/web-ui";
import { ArrowLeft, Lock, SearchX } from "lucide-react";
import { useTranslations } from "@rakoi/i18n";
import { useGroupDetail, groupDetailQueryOptions } from "@/hooks/use-group-detail";
import { groupBalancesQueryOptions } from "@/hooks/use-group-balances";
import { recurringQueryOptions } from "@/hooks/use-recurring-configs";
import { GroupScreen } from "@/components/v2/group/group-screen";

export const Route = createFileRoute("/_authenticated/groups/$groupId/")({
  // How the expenses are shown ("My share" unless the URL says otherwise), and
  // whether people and settings are open.
  validateSearch: (search: Record<string, unknown>): { view?: "person"; panel?: "people" } => ({
    ...(search.view === "person" && { view: "person" as const }),
    ...(search.panel === "people" && { panel: "people" as const }),
  }),
  loader: ({ context, params }) => {
    // Never rejects: its section reports its own failure.
    const recurring = context.queryClient.prefetchQuery(recurringQueryOptions(params.groupId));
    return Promise.all([
      context.queryClient.ensureQueryData(groupDetailQueryOptions(params.groupId)),
      context.queryClient.ensureQueryData(groupBalancesQueryOptions(params.groupId)),
      // A navigation in the browser does not wait for it. The server render
      // does: otherwise it draws the skeleton while the data can reach the
      // browser before hydration, and React then reports a mismatch (seen in
      // about one production load in twenty).
      typeof window === "undefined" ? recurring : undefined,
    ]);
  },
  component: GroupDetailPage,
  pendingComponent: LoadingSkeleton,
  pendingMs: 0,
});

function GroupDetailPage() {
  const { groupId } = Route.useParams();
  const { data: response, isPending, error } = useGroupDetail(groupId);

  if (isPending) return <LoadingSkeleton />;
  if (error || !response?.data) {
    return <GroupLoadError code={response?.error?.code} />;
  }

  // The key resets what the screen remembers when moving to another group.
  return <GroupScreen key={groupId} detail={response.data} />;
}

// --- Shared Small Components ---

function GroupLoadError({ code }: { code: string | undefined }) {
  const t = useTranslations("groups");
  const variant =
    code === "FORBIDDEN"
      ? {
          icon: <Lock className="h-6 w-6 text-fg-muted" />,
          title: t("private"),
          body: t("privateDesc"),
        }
      : code === "NOT_FOUND"
        ? {
            icon: <SearchX className="h-6 w-6 text-fg-muted" />,
            title: t("notFound"),
            body: t("notFoundDesc"),
          }
        : {
            icon: <SearchX className="h-6 w-6 text-fg-muted" />,
            title: t("loadError"),
            body: t("loadErrorDesc"),
          };

  return (
    <div className="container mx-auto px-4 py-16 max-w-md" data-testid="group-load-error">
      <Card>
        <CardContent className="p-8 flex flex-col items-center text-center gap-3">
          <div className="h-12 w-12 rounded-full bg-muted flex items-center justify-center">
            {variant.icon}
          </div>
          <h1 className="font-display font-bold text-lg text-fg">{variant.title}</h1>
          <p className="text-sm text-fg-muted">{variant.body}</p>
          <Link to="/groups" className="no-underline mt-2">
            <Button variant="outline" size="sm">
              <ArrowLeft />
              {t("backToGroups")}
            </Button>
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl space-y-4">
      <Skeleton className="h-10 w-1/3" />
      <div className="grid grid-cols-2 gap-2.5">
        <Skeleton className="h-20" />
        <Skeleton className="h-20" />
      </div>
      <Skeleton className="h-16" />
      <div className="space-y-2.5">
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
      </div>
      <Skeleton className="h-10 w-1/2" />
    </div>
  );
}
