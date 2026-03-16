import { createFileRoute, Link } from "@tanstack/react-router";
import { Button, Card, CardContent, Skeleton, Badge } from "@rakoi/web-ui";
import { ArrowLeft, Plus, BarChart3, Users, Copy, Check } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { CURRENCY_INFO } from "@rakoi/domain/constants";
import type { Currency } from "@rakoi/domain/constants";
import { useGroupDetail, groupDetailQueryOptions } from "@/hooks/use-group-detail";
import type { GroupMember } from "@/server-functions/get-group";
import { captureException } from "@/lib/analytics";

export const Route = createFileRoute("/_authenticated/groups/$groupId/")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(groupDetailQueryOptions(params.groupId)),
  component: GroupDetailPage,
});

function formatAmount(amount: number, currencyCode: string): string {
  const info = CURRENCY_INFO[currencyCode as Currency];
  if (!info) return `${amount}`;
  const value = (amount / 100).toFixed(info.decimalPlaces);
  return `${info.symbol}${value}`;
}

function joinWithAnd(items: string[]): string {
  if (items.length <= 1) return items.join("");
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

function formatDate(date: Date): string {
  return new Date(date).toLocaleDateString("es-PE", {
    month: "short",
    day: "numeric",
  });
}

function GroupDetailPage() {
  const { groupId } = Route.useParams();
  const context = Route.useRouteContext();
  const currentUserId = context.session?.user?.id;
  const { data: response, isPending, error } = useGroupDetail(groupId);
  const [showMembers, setShowMembers] = useState(false);

  if (isPending) return <LoadingSkeleton />;
  if (error || !response?.data) {
    return (
      <div className="container mx-auto px-4 py-8 max-w-4xl">
        <Card>
          <CardContent className="p-8 text-center">
            <p className="text-destructive">Failed to load group</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const { group, members, recentExpenses } = response.data;

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-3">
          <Link to="/groups">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <h1 className="text-3xl font-bold">{group.name}</h1>
        </div>
        <Button variant="outline" size="sm" onClick={() => setShowMembers(!showMembers)}>
          <Users className="h-4 w-4 mr-2" />
          {group.memberCount}
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-3 mb-8">
        {/* Total Expenses */}
        <Card className="md:col-span-2">
          <CardContent className="p-6">
            <p className="text-sm text-muted-foreground mb-1">Total Expenses</p>
            <p className="text-4xl font-bold">
              {formatAmount(group.totalExpenses, group.currencyCode)}
            </p>
            <p className="text-sm text-muted-foreground mt-2">
              {group.expenseCount} expense{group.expenseCount !== 1 ? "s" : ""}
            </p>
          </CardContent>
        </Card>

        {/* User Balance */}
        <Card>
          <CardContent className="p-6">
            <p className="text-sm text-muted-foreground mb-1">Your Balance</p>
            <BalanceDisplay balance={group.userBalance} currencyCode={group.currencyCode} />
          </CardContent>
        </Card>
      </div>

      {/* Actions */}
      <div className="flex gap-3 mb-8">
        <Link to="/groups/$groupId/expenses/new" params={{ groupId }}>
          <Button>
            <Plus className="h-4 w-4 mr-2" />
            Add Expense
          </Button>
        </Link>
        <Link to="/groups/$groupId/balances" params={{ groupId }}>
          <Button variant="outline">
            <BarChart3 className="h-4 w-4 mr-2" />
            View Balances
          </Button>
        </Link>
      </div>

      {/* Recent Expenses */}
      <div className="mb-8">
        <h2 className="text-xl font-semibold mb-4">Recent Expenses</h2>
        {recentExpenses.length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center">
              <p className="text-muted-foreground">No expenses yet. Add your first one!</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-2">
            {recentExpenses.map((expense) => (
              <Card key={expense.id}>
                <CardContent className="p-4 flex items-center justify-between">
                  <div>
                    <p className="font-medium">{expense.description}</p>
                    <p className="text-sm text-muted-foreground">
                      {formatDate(expense.createdAt)} &middot; Paid by{" "}
                      {joinWithAnd(
                        expense.paidBy.map((p) => (p.userId === currentUserId ? "You" : p.name)),
                      )}
                    </p>
                  </div>
                  <p className="font-semibold text-lg">
                    {formatAmount(expense.amount, expense.currencyCode)}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Members Drawer */}
      {showMembers && (
        <MembersDrawer
          members={members}
          currencyCode={group.currencyCode}
          currentUserId={currentUserId}
          inviteCode={group.inviteCode}
          onClose={() => setShowMembers(false)}
        />
      )}
    </div>
  );
}

function BalanceDisplay({ balance, currencyCode }: { balance: number; currencyCode: string }) {
  if (balance === 0) {
    return <p className="text-2xl font-bold text-muted-foreground">All settled</p>;
  }
  if (balance > 0) {
    return (
      <div>
        <p className="text-2xl font-bold text-green-500">{formatAmount(balance, currencyCode)}</p>
        <p className="text-sm text-green-500">You're owed</p>
      </div>
    );
  }
  return (
    <div>
      <p className="text-2xl font-bold text-red-500">
        {formatAmount(Math.abs(balance), currencyCode)}
      </p>
      <p className="text-sm text-red-500">You owe</p>
    </div>
  );
}

function MembersDrawer({
  members,
  currencyCode,
  currentUserId,
  inviteCode,
  onClose,
}: {
  members: GroupMember[];
  currencyCode: string;
  currentUserId: string | undefined;
  inviteCode: string;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const inviteUrl =
    typeof window !== "undefined" ? `${window.location.origin}/join/${inviteCode}` : "";

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      captureException(err, { source: "clipboard_copy" });
      toast.error("Failed to copy link");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative w-full max-w-sm bg-background border-l shadow-xl p-6 overflow-y-auto">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-semibold">Members</h2>
          <Button variant="ghost" size="sm" onClick={onClose}>
            &times;
          </Button>
        </div>
        <div className="space-y-4">
          {members.map((member) => (
            <div key={member.id} className="flex items-center justify-between py-2">
              <div>
                <p className="font-medium">
                  {member.userId === currentUserId ? "You" : member.name}
                  {member.role === "admin" && (
                    <Badge variant="outline" className="ml-2 text-xs">
                      admin
                    </Badge>
                  )}
                </p>
                <p className="text-sm text-muted-foreground">{member.email}</p>
              </div>
              <MemberBalance balance={member.balance} currencyCode={currencyCode} />
            </div>
          ))}
        </div>

        <hr className="my-6 border-border" />

        <div>
          <p className="text-sm font-medium mb-2">Invite Link</p>
          <div className="flex items-center gap-2">
            <code className="flex-1 text-xs bg-muted px-3 py-2 rounded-md truncate">
              {inviteUrl}
            </code>
            <Button variant="outline" size="sm" onClick={handleCopyLink}>
              {copied ? <Check className="h-4 w-4 text-green-500" /> : <Copy className="h-4 w-4" />}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function MemberBalance({ balance, currencyCode }: { balance: number; currencyCode: string }) {
  if (balance === 0) return <span className="text-sm text-muted-foreground">Settled</span>;
  if (balance > 0) {
    return <span className="text-sm text-green-500">+{formatAmount(balance, currencyCode)}</span>;
  }
  return <span className="text-sm text-red-500">{formatAmount(balance, currencyCode)}</span>;
}

function LoadingSkeleton() {
  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl space-y-4">
      <Skeleton className="h-10 w-1/3" />
      <div className="grid gap-4 md:grid-cols-3">
        <Skeleton className="h-32 md:col-span-2" />
        <Skeleton className="h-32" />
      </div>
      <Skeleton className="h-16" />
      <Skeleton className="h-10 w-1/2" />
      <div className="space-y-2">
        <Skeleton className="h-16" />
        <Skeleton className="h-16" />
        <Skeleton className="h-16" />
      </div>
    </div>
  );
}
