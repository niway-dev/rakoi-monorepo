import { createFileRoute, Link } from "@tanstack/react-router";
import * as stylex from "@stylexjs/stylex";
import { Button, Card, CardContent, Skeleton } from "@rakoi/web-ui";
import { colors, typography } from "@rakoi/web-ui/lib/tokens.stylex";
import { text } from "@rakoi/web-ui/lib/rakoi-text.stylex";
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

// --- Loading and load failure ---

const styles = stylex.create({
  page: {
    boxSizing: "border-box",
    fontFamily: typography.fontSans,
    marginInline: "auto",
    paddingInline: 16,
    width: "100%",
  },
  errorPage: {
    maxWidth: 448,
    paddingBlock: 64,
  },
  errorContent: {
    alignItems: "center",
    display: "flex",
    flexDirection: "column",
    gap: 12,
    paddingBlock: 32,
    paddingInline: 32,
    textAlign: "center",
  },
  errorIcon: {
    alignItems: "center",
    backgroundColor: colors.muted,
    borderRadius: 9999,
    color: colors.mutedForeground,
    display: "flex",
    height: 48,
    justifyContent: "center",
    width: 48,
  },
  errorTitle: {
    fontSize: 18,
    lineHeight: "28px",
  },
  errorBody: {
    color: colors.mutedForeground,
    fontSize: 14,
    margin: 0,
  },
  back: {
    marginBlockStart: 8,
    paddingInline: 12,
  },
  loadingPage: {
    display: "flex",
    flexDirection: "column",
    gap: 16,
    maxWidth: 896,
    paddingBlock: 32,
  },
  pair: {
    display: "grid",
    gap: 10,
    gridTemplateColumns: "1fr 1fr",
  },
  list: {
    display: "flex",
    flexDirection: "column",
    gap: 10,
  },
  heading: {
    height: 40,
    width: "33.333%",
  },
  amount: {
    height: 80,
  },
  bar: {
    height: 64,
  },
  row: {
    height: 96,
  },
  footer: {
    height: 40,
    width: "50%",
  },
});

function GroupLoadError({ code }: { code: string | undefined }) {
  const t = useTranslations("groups");
  const variant =
    code === "FORBIDDEN"
      ? { Icon: Lock, title: t("private"), body: t("privateDesc") }
      : code === "NOT_FOUND"
        ? { Icon: SearchX, title: t("notFound"), body: t("notFoundDesc") }
        : { Icon: SearchX, title: t("loadError"), body: t("loadErrorDesc") };

  return (
    <div data-testid="group-load-error" {...stylex.props(styles.page, styles.errorPage)}>
      <Card>
        <CardContent style={styles.errorContent}>
          <div {...stylex.props(styles.errorIcon)}>
            <variant.Icon size={24} aria-hidden="true" />
          </div>
          <h1 {...stylex.props(text.title, styles.errorTitle)}>{variant.title}</h1>
          <p {...stylex.props(styles.errorBody)}>{variant.body}</p>
          <Button
            variant="outline"
            size="sm"
            style={styles.back}
            nativeButton={false}
            render={<Link to="/groups" />}
          >
            <ArrowLeft size={14} />
            {t("backToGroups")}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div {...stylex.props(styles.page, styles.loadingPage)}>
      <Skeleton style={styles.heading} />
      <div {...stylex.props(styles.pair)}>
        <Skeleton style={styles.amount} />
        <Skeleton style={styles.amount} />
      </div>
      <Skeleton style={styles.bar} />
      <div {...stylex.props(styles.list)}>
        <Skeleton style={styles.row} />
        <Skeleton style={styles.row} />
      </div>
      <Skeleton style={styles.footer} />
    </div>
  );
}
