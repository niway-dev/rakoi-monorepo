import { createFileRoute, Link, useLocation } from "@tanstack/react-router";
import {
  Button,
  Card,
  CardContent,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Skeleton,
} from "@rakoi/web-ui";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { Eye, ListFilter, Lock, LogIn, Receipt, UserPlus } from "lucide-react";
import { CURRENCY_INFO } from "@rakoi/domain/constants";
import type { Currency } from "@rakoi/domain/constants";
import { formatAmount } from "@/lib/format";
import { api } from "@/lib/api-client";
import { ExpenseBreakdownTeaser } from "@/components/share-page/expense-teaser";
import { SettlementsNeeded } from "@/components/share-page/settlements-needed";

interface ShareMember {
  member_id: string;
  display_name: string;
  is_offline: boolean;
  total_paid: number;
  total_owed: number;
  balance: number;
}

interface ShareSettlement {
  from_member_id: string;
  from_name: string;
  to_member_id: string;
  to_name: string;
  amount: number;
}

interface ShareSummaryData {
  group_name: string;
  group_id: string;
  currency: string;
  total_expenses: number;
  members: ShareMember[];
  settlements: ShareSettlement[];
  generated_at: string;
  created_at: string;
  view_count: number;
}

const shareSummaryQueryOptions = (slug: string) =>
  queryOptions({
    queryKey: ["share-summary", slug],
    queryFn: async () => {
      const res = await api.sharing.getShareSummary({ slug });
      if (!res.data) return res;
      // Parse snapshot and reconstruct ShareSummaryData
      let parsed: Omit<ShareSummaryData, "group_id" | "created_at" | "view_count">;
      try {
        parsed = JSON.parse(res.data.snapshot);
      } catch {
        return { data: null, error: { message: "Invalid summary data" } };
      }
      return {
        data: {
          ...parsed,
          group_id: "",
          created_at:
            res.data.createdAt instanceof Date
              ? res.data.createdAt.toISOString()
              : String(res.data.createdAt),
          view_count: res.data.viewCount,
        } as ShareSummaryData,
        error: null,
      };
    },
  });

export const Route = createFileRoute("/s/$slug")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(shareSummaryQueryOptions(params.slug)),
  head: ({ loaderData }) => {
    const data = (loaderData as { data?: ShareSummaryData } | undefined)?.data;
    if (!data) {
      return { meta: [{ title: "Rakoi — Summary not found" }] };
    }
    const info = CURRENCY_INFO[data.currency as Currency];
    const total = info
      ? `${info.symbol}${(data.total_expenses / 100).toFixed(info.decimalPlaces)}`
      : `${data.total_expenses}`;
    const description = `${data.members.length} members · Total: ${total} · ${data.settlements.length} settlement${data.settlements.length !== 1 ? "s" : ""} pending`;

    return {
      meta: [
        { title: `${data.group_name} — Rakoi` },
        { name: "description", content: description },
        { property: "og:title", content: `${data.group_name} — Expense Summary` },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { property: "og:image", content: "/logo.svg" },
        { property: "og:site_name", content: "Rakoi" },
      ],
    };
  },
  component: ShareSummaryPage,
  pendingComponent: LoadingSkeleton,
  pendingMs: 0,
});

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("es-PE", {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function ShareSummaryPage() {
  const { slug } = Route.useParams();
  const { isAuthenticated } = Route.useRouteContext();
  const { data: response, isPending } = useQuery(shareSummaryQueryOptions(slug));

  if (isPending) return <LoadingSkeleton />;

  if (!response?.data) {
    return (
      <div className="container mx-auto px-4 py-12 max-w-2xl">
        <Card>
          <CardContent className="p-8 text-center">
            <p className="text-negative font-medium">Summary not found</p>
            <p className="text-fg-muted text-xs mt-2">
              This share link may have expired or does not exist.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const data = response.data as ShareSummaryData;
  const currentPath = `/s/${slug}`;

  return (
    <div className="container mx-auto px-4 py-8 max-w-2xl">
      {/* Header */}
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl text-fg tracking-tight">
            {data.group_name}
          </h1>
          <p className="text-xs text-fg-muted mt-1">Shared expense summary</p>
        </div>
        {!isAuthenticated && <SeeDetailsDialog />}
      </div>

      {/* Total Expenses */}
      <Card className="mb-6">
        <CardContent className="p-5">
          <p className="text-[11px] uppercase tracking-widest text-fg-muted font-bold mb-2">
            Total Expenses
          </p>
          <p className="font-display font-bold text-3xl text-gold-400 tracking-tight">
            {formatAmount(data.total_expenses, data.currency)}
          </p>
          <p className="text-xs text-fg-muted mt-1">
            {data.members.length} member{data.members.length !== 1 ? "s" : ""}
          </p>
        </CardContent>
      </Card>

      {/* Expense Breakdown teaser — blurred fake grid to entice signup */}
      <ExpenseBreakdownTeaser
        members={data.members}
        currency={data.currency}
        redirectPath={currentPath}
      />

      {/* Simplified Settlements */}
      <SettlementsNeeded settlements={data.settlements} currency={data.currency} />

      {/* CTA Card — only for unauthenticated viewers */}
      {!isAuthenticated && <SignupCTACard redirectPath={currentPath} />}

      {/* Footer */}
      <div className="flex items-center justify-between text-xs text-fg-muted pt-4 border-t border-border">
        <p>Generated on {formatDate(data.generated_at)}</p>
        <div className="flex items-center gap-1">
          <Eye className="size-3.5" />
          <span>
            {data.view_count} view{data.view_count !== 1 ? "s" : ""}
          </span>
        </div>
      </div>

      {/* Rakoi branding */}
      <div className="text-center mt-8">
        <p className="text-xs text-fg-muted">
          Powered by <span className="font-display font-bold text-accent">Rakoi</span>
        </p>
      </div>
    </div>
  );
}

function SeeDetailsDialog() {
  const currentPath = useLocation({ select: (l) => l.pathname });

  return (
    <Dialog>
      <DialogTrigger
        render={
          <Button variant="outline" size="sm" className="shrink-0">
            <ListFilter className="size-3.5" />
            See details
          </Button>
        }
      />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            <div className="flex items-center gap-2">
              <Lock className="size-4 text-fg-muted" />
              Full details require an account
            </div>
          </DialogTitle>
          <DialogDescription>
            Sign up to see every expense, who paid what, how amounts were split, and confirm
            payments directly from the app.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2.5 py-1">
          <div className="flex items-center gap-3 text-xs text-fg-secondary">
            <Receipt className="size-4 text-accent shrink-0" />
            <span>View individual expenses and receipts</span>
          </div>
          <div className="flex items-center gap-3 text-xs text-fg-secondary">
            <ListFilter className="size-4 text-accent shrink-0" />
            <span>See detailed splits per person</span>
          </div>
          <div className="flex items-center gap-3 text-xs text-fg-secondary">
            <Lock className="size-4 text-positive shrink-0" />
            <span>Confirm and track payments</span>
          </div>
        </div>
        <DialogFooter>
          <Link to="/auth/signup" search={{ redirect: currentPath }} className="w-full sm:w-auto">
            <Button className="w-full">
              <UserPlus className="size-3.5" />
              Create account
            </Button>
          </Link>
          <Link to="/auth/login" search={{ redirect: currentPath }} className="w-full sm:w-auto">
            <Button variant="outline" className="w-full">
              <LogIn className="size-3.5" />
              Log in
            </Button>
          </Link>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SignupCTACard({ redirectPath }: { redirectPath: string }) {
  return (
    <Card className="mb-6 border-accent/30 bg-accent/[0.03]">
      <CardContent className="p-5">
        <div className="flex flex-col gap-4">
          <div>
            <p className="font-display font-bold text-sm text-fg mb-1">Want the full picture?</p>
            <p className="text-xs text-fg-secondary leading-relaxed">
              This is just a summary. Log in to see every expense, how each amount was split, and
              confirm payments when they're done.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <Link to="/auth/signup" search={{ redirect: redirectPath }} className="flex-1">
              <Button className="w-full" size="sm">
                <UserPlus className="size-3.5" />
                Sign up free
              </Button>
            </Link>
            <Link to="/auth/login" search={{ redirect: redirectPath }} className="flex-1">
              <Button variant="outline" className="w-full" size="sm">
                <LogIn className="size-3.5" />I have an account
              </Button>
            </Link>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function LoadingSkeleton() {
  return (
    <div className="container mx-auto px-4 py-8 max-w-2xl space-y-4">
      <Skeleton className="h-10 w-2/3" />
      <Skeleton className="h-32" />
      <Skeleton className="h-48" />
      <Skeleton className="h-32" />
    </div>
  );
}
