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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@rakoi/web-ui";
import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Check,
  Clock,
  Eye,
  ListFilter,
  Lock,
  LogIn,
  Receipt,
  Send,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { CURRENCY_INFO } from "@rakoi/domain/constants";
import type { Currency } from "@rakoi/domain/constants";
import { getShareSummary } from "@/server-functions/share-summary";
import {
  requestToJoinGroup,
  getJoinRequestStatus,
  cancelJoinRequest,
} from "@/server-functions/join-request";
import { captureException } from "@/lib/analytics";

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
    queryFn: () => getShareSummary({ data: { slug } }),
  });

const joinRequestStatusQueryOptions = (groupId: string) =>
  queryOptions({
    queryKey: ["join-request-status", groupId],
    queryFn: () => getJoinRequestStatus({ data: { groupId } }),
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

function formatAmount(amount: number, currencyCode: string): string {
  const info = CURRENCY_INFO[currencyCode as Currency];
  if (!info) return `${amount}`;
  const value = (amount / 100).toFixed(info.decimalPlaces);
  return `${info.symbol}${value}`;
}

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
        {isAuthenticated ? <JoinGroupButton groupId={data.group_id} /> : <SeeDetailsDialog />}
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

      {/* Member Breakdown */}
      <section className="mb-6">
        <h2 className="font-display font-bold text-base text-fg mb-3">Member Breakdown</h2>
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Member</TableHead>
                <TableHead className="text-right">Paid</TableHead>
                <TableHead className="text-right">Owed</TableHead>
                <TableHead className="text-right">Balance</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.members.map((member) => (
                <TableRow key={member.member_id}>
                  <TableCell className="text-fg font-medium">{member.display_name}</TableCell>
                  <TableCell className="text-right text-fg-secondary">
                    {formatAmount(member.total_paid, data.currency)}
                  </TableCell>
                  <TableCell className="text-right text-fg-secondary">
                    {formatAmount(member.total_owed, data.currency)}
                  </TableCell>
                  <TableCell className="text-right">
                    <BalanceText balance={member.balance} currencyCode={data.currency} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      </section>

      {/* Simplified Settlements */}
      <section className="mb-6">
        <h2 className="font-display font-bold text-base text-fg mb-3">Settlements Needed</h2>
        {data.settlements.length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center">
              <p className="text-fg-secondary text-xs">All settled!</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {data.settlements.map((settlement, i) => (
              <Card key={`settlement-${i}`}>
                <CardContent className="p-4 flex items-center gap-2">
                  <span className="size-7 rounded-md bg-negative-muted border border-negative-border flex items-center justify-center text-negative text-xs font-bold shrink-0">
                    {settlement.from_name.charAt(0).toUpperCase()}
                  </span>
                  <span className="text-xs font-medium text-fg">{settlement.from_name}</span>
                  <ArrowRight className="size-3.5 text-accent shrink-0" />
                  <span className="size-7 rounded-md bg-positive-muted border border-positive-border flex items-center justify-center text-positive text-xs font-bold shrink-0">
                    {settlement.to_name.charAt(0).toUpperCase()}
                  </span>
                  <span className="text-xs font-medium text-fg">{settlement.to_name}</span>
                  <span className="ml-auto font-display font-bold text-base text-gold-400 shrink-0">
                    {formatAmount(settlement.amount, data.currency)}
                  </span>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* CTA Card */}
      {isAuthenticated ? (
        <JoinGroupCTACard groupId={data.group_id} groupName={data.group_name} />
      ) : (
        <SignupCTACard />
      )}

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

function SignupCTACard() {
  const currentPath = useLocation({ select: (l) => l.pathname });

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
            <Link to="/auth/signup" search={{ redirect: currentPath }} className="flex-1">
              <Button className="w-full" size="sm">
                <UserPlus className="size-3.5" />
                Sign up free
              </Button>
            </Link>
            <Link to="/auth/login" search={{ redirect: currentPath }} className="flex-1">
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

function JoinGroupButton({ groupId }: { groupId: string }) {
  const { data: statusResponse } = useQuery(joinRequestStatusQueryOptions(groupId));
  const status = statusResponse?.data?.status;

  if (status === "member") {
    return (
      <Link to="/groups/$groupId" params={{ groupId }}>
        <Button variant="outline" size="sm" className="shrink-0">
          <Users className="size-3.5" />
          View group
        </Button>
      </Link>
    );
  }

  if (status === "pending") {
    return <CancelRequestButton groupId={groupId} />;
  }

  return <AskToJoinDialog groupId={groupId} />;
}

function AskToJoinDialog({ groupId }: { groupId: string }) {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: () => requestToJoinGroup({ data: { groupId } }),
    onSuccess: (response) => {
      if (response.error) {
        toast.error(response.error.message);
        return;
      }
      toast.success("Join request sent! The group admin will review it.");
      queryClient.invalidateQueries({ queryKey: ["join-request-status", groupId] });
    },
    onError: (error) => {
      captureException(error, { source: "request_to_join_group" });
      toast.error("Failed to send join request");
    },
  });

  return (
    <Dialog>
      <DialogTrigger
        render={
          <Button size="sm" className="shrink-0">
            <Send className="size-3.5" />
            Ask to join
          </Button>
        }
      />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            <div className="flex items-center gap-2">
              <Users className="size-4 text-accent" />
              Ask to join this group
            </div>
          </DialogTitle>
          <DialogDescription>
            Send a request to the group admin. Once approved, you'll be able to see all expenses,
            splits, and confirm payments.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            className="w-full sm:w-auto"
            onClick={() => mutation.mutate()}
            disabled={mutation.isPending}
          >
            {mutation.isPending ? (
              "Sending..."
            ) : (
              <>
                <Send className="size-3.5" />
                Send request
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CancelRequestButton({ groupId }: { groupId: string }) {
  const queryClient = useQueryClient();

  const cancelMutation = useMutation({
    mutationFn: () => cancelJoinRequest({ data: { groupId } }),
    onSuccess: (response) => {
      if (response.error) {
        toast.error(response.error.message);
        return;
      }
      toast.success("Request cancelled");
      queryClient.invalidateQueries({ queryKey: ["join-request-status", groupId] });
    },
    onError: (error) => {
      captureException(error, { source: "cancel_join_request" });
      toast.error("Failed to cancel request");
    },
  });

  return (
    <Button
      variant="outline"
      size="sm"
      className="shrink-0"
      onClick={() => cancelMutation.mutate()}
      disabled={cancelMutation.isPending}
    >
      {cancelMutation.isPending ? (
        "Cancelling..."
      ) : (
        <>
          <Clock className="size-3.5" />
          Cancel request
        </>
      )}
    </Button>
  );
}

function JoinGroupCTACard({ groupId, groupName }: { groupId: string; groupName: string }) {
  const { data: statusResponse } = useQuery(joinRequestStatusQueryOptions(groupId));
  const status = statusResponse?.data?.status;

  if (status === "member") {
    return (
      <Card className="mb-6 border-positive/30 bg-positive/[0.03]">
        <CardContent className="p-5">
          <div className="flex items-center gap-3">
            <Check className="size-5 text-positive shrink-0" />
            <div>
              <p className="font-display font-bold text-sm text-fg">You're a member</p>
              <p className="text-xs text-fg-secondary mt-0.5">
                You have full access to this group's expenses and payments.
              </p>
            </div>
            <Link to="/groups/$groupId" params={{ groupId }} className="ml-auto shrink-0">
              <Button size="sm">
                <ArrowRight className="size-3.5" />
                Open group
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (status === "pending") {
    return (
      <Card className="mb-6 border-gold-400/30 bg-gold-400/[0.03]">
        <CardContent className="p-5">
          <div className="flex items-center gap-3">
            <Clock className="size-5 text-gold-400 shrink-0" />
            <div className="flex-1">
              <p className="font-display font-bold text-sm text-fg">Request pending</p>
              <p className="text-xs text-fg-secondary mt-0.5">
                Your request to join "{groupName}" is waiting for admin approval.
              </p>
            </div>
            <CancelRequestButton groupId={groupId} />
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="mb-6 border-accent/30 bg-accent/[0.03]">
      <CardContent className="p-5">
        <div className="flex flex-col gap-4">
          <div>
            <p className="font-display font-bold text-sm text-fg mb-1">Want the full picture?</p>
            <p className="text-xs text-fg-secondary leading-relaxed">
              Ask to join this group to see every expense, how each amount was split, and confirm
              payments when they're done.
            </p>
          </div>
          <AskToJoinDialog groupId={groupId} />
        </div>
      </CardContent>
    </Card>
  );
}

function BalanceText({ balance, currencyCode }: { balance: number; currencyCode: string }) {
  if (balance === 0) return <span className="text-fg-muted">Settled</span>;
  if (balance > 0) {
    return (
      <span className="text-positive font-display font-bold">
        +{formatAmount(balance, currencyCode)}
      </span>
    );
  }
  return (
    <span className="text-negative font-display font-bold">
      {formatAmount(balance, currencyCode)}
    </span>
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
