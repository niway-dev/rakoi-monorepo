import { createFileRoute, Link } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  Button,
  Card,
  CardContent,
  Dialog,
  DialogContent,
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
import { ArrowLeft, ArrowRight, Info, Pencil } from "lucide-react";
import { queryOptions, useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { CURRENCY_INFO } from "@rakoi/domain/constants";
import type { Currency } from "@rakoi/domain/constants";
import { getGroupBalances, type ExpenseRow } from "@/server-functions/get-group-balances";
import { createSettlement } from "@/server-functions/create-settlement";
import { groupDetailKeys } from "@/hooks/use-group-detail";
import { groupKeys } from "@/hooks/use-groups";
import { track, captureException } from "@/lib/analytics";

const balanceKeys = {
  all: ["group-balances"] as const,
  detail: (groupId: string) => [...balanceKeys.all, groupId] as const,
};

const balancesQueryOptions = (groupId: string) =>
  queryOptions({
    queryKey: balanceKeys.detail(groupId),
    queryFn: () => getGroupBalances({ data: { groupId } }),
  });

export const Route = createFileRoute("/_authenticated/groups/$groupId/balances")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(balancesQueryOptions(params.groupId)),
  component: BalancesPage,
});

function formatAmount(amount: number, currencyCode: string): string {
  const info = CURRENCY_INFO[currencyCode as Currency];
  if (!info) return `${amount}`;
  const value = (amount / 100).toFixed(info.decimalPlaces);
  return `${info.symbol}${value}`;
}

function getSplitType(splits: ExpenseRow["splits"], totalMembers: number): string {
  if (splits.length === 0) return "—";
  const firstAmount = splits[0]!.amount;
  const allEqual = splits.every((s) => s.amount === firstAmount);
  if (allEqual && splits.length === totalMembers) return "Equal (all)";
  if (allEqual) return "Equal (select)";
  return "Custom";
}

function formatDate(date: Date): string {
  return new Date(date).toLocaleDateString("es-PE", {
    month: "short",
    day: "numeric",
  });
}

function BalancesPage() {
  const { groupId } = Route.useParams();
  const { data: response, isPending } = useQuery(balancesQueryOptions(groupId));
  const context = Route.useRouteContext();
  const currentUserId = context.session?.user?.id;

  if (isPending || !response?.data) {
    return (
      <div className="container mx-auto px-4 py-8 max-w-4xl space-y-4">
        <Skeleton className="h-10 w-1/3" />
        <Skeleton className="h-64" />
        <Skeleton className="h-48" />
      </div>
    );
  }

  const { currencyCode, totalExpenses, expenses, memberBreakdown, simplifiedDebts, settlements } =
    response.data;

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      {/* Header */}
      <div className="flex items-center gap-3 mb-8">
        <Link to="/groups/$groupId" params={{ groupId }}>
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <h1 className="text-3xl font-bold">Balance Details</h1>
      </div>

      {/* All Expenses */}
      <section className="mb-8">
        <h2 className="text-xl font-semibold mb-4">All Expenses</h2>
        {expenses.length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center">
              <p className="text-muted-foreground">No expenses yet</p>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Paid by</TableHead>
                  <TableHead>Divided by</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {expenses.map((expense) => (
                  <TableRow key={expense.id}>
                    <TableCell className="text-muted-foreground">
                      {formatDate(expense.createdAt)}
                    </TableCell>
                    <TableCell>{expense.description}</TableCell>
                    <TableCell className="text-right font-medium">
                      {formatAmount(expense.amount, currencyCode)}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {expense.paidBy
                        .map((p) => (p.userId === currentUserId ? "You" : p.name))
                        .join(", ")}
                    </TableCell>
                    <TableCell>
                      <SplitDetailDialog
                        expense={expense}
                        currencyCode={currencyCode}
                        totalMembers={memberBreakdown.length}
                        currentUserId={currentUserId}
                      />
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Link
                          to="/groups/$groupId/expenses/$expenseId/edit"
                          params={{ groupId, expenseId: expense.id }}
                        >
                          <Button variant="ghost" size="icon-sm">
                            <Pencil className="h-4 w-4" />
                          </Button>
                        </Link>
                        <ExpenseDetailDialog
                          expense={expense}
                          currencyCode={currencyCode}
                          currentUserId={currentUserId}
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                <TableRow className="font-bold">
                  <TableCell />
                  <TableCell>TOTAL</TableCell>
                  <TableCell className="text-right">
                    {formatAmount(totalExpenses, currencyCode)}
                  </TableCell>
                  <TableCell />
                  <TableCell />
                  <TableCell />
                </TableRow>
              </TableBody>
            </Table>
          </Card>
        )}
      </section>

      {/* Member Breakdown */}
      <section className="mb-8">
        <h2 className="text-xl font-semibold mb-4">Member Breakdown</h2>
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Member</TableHead>
                <TableHead className="text-right">Total Paid</TableHead>
                <TableHead className="text-right">Total Owed</TableHead>
                <TableHead className="text-right">Balance</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {memberBreakdown.map((member) => (
                <TableRow key={member.userId}>
                  <TableCell className="font-medium">
                    {member.userId === currentUserId ? "You" : member.name}
                  </TableCell>
                  <TableCell className="text-right">
                    {formatAmount(member.totalPaid, currencyCode)}
                  </TableCell>
                  <TableCell className="text-right">
                    {formatAmount(member.totalOwed, currencyCode)}
                  </TableCell>
                  <TableCell className="text-right">
                    <BalanceText balance={member.balance} currencyCode={currencyCode} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      </section>

      {/* Simplified Debts */}
      <section className="mb-8">
        <h2 className="text-xl font-semibold mb-4">Settlements Needed</h2>
        {simplifiedDebts.length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center">
              <p className="text-muted-foreground">All settled!</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {simplifiedDebts.map((debt, i) => (
              <DebtCard
                key={`debt-${i}`}
                debt={debt}
                currencyCode={currencyCode}
                groupId={groupId}
                currentUserId={currentUserId}
              />
            ))}
          </div>
        )}
      </section>

      {/* Settlement History */}
      {settlements.length > 0 && (
        <section>
          <h2 className="text-xl font-semibold mb-4">Settlement History</h2>
          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>From</TableHead>
                  <TableHead>To</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {settlements.map((settlement) => (
                  <TableRow key={settlement.id}>
                    <TableCell className="text-muted-foreground">
                      {formatDate(settlement.createdAt)}
                    </TableCell>
                    <TableCell>
                      {settlement.fromUserId === currentUserId ? "You" : settlement.fromName}
                    </TableCell>
                    <TableCell>
                      {settlement.toUserId === currentUserId ? "You" : settlement.toName}
                    </TableCell>
                    <TableCell className="text-right font-medium">
                      {formatAmount(settlement.amount, currencyCode)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </section>
      )}
    </div>
  );
}

function BalanceText({ balance, currencyCode }: { balance: number; currencyCode: string }) {
  if (balance === 0) return <span className="text-muted-foreground">Settled</span>;
  if (balance > 0) {
    return (
      <span className="text-green-500 font-medium">+{formatAmount(balance, currencyCode)}</span>
    );
  }
  return <span className="text-red-500 font-medium">{formatAmount(balance, currencyCode)}</span>;
}

function ExpenseDetailDialog({
  expense,
  currencyCode,
  currentUserId,
}: {
  expense: ExpenseRow;
  currencyCode: string;
  currentUserId: string | undefined;
}) {
  const displayName = (userId: string, name: string) => (userId === currentUserId ? "You" : name);

  return (
    <Dialog>
      <DialogTrigger render={<Button variant="ghost" size="icon-sm" />}>
        <Info className="h-4 w-4" />
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{expense.description}</DialogTitle>
          <p className="text-muted-foreground">
            {formatDate(expense.createdAt)} &middot; {formatAmount(expense.amount, currencyCode)}
          </p>
        </DialogHeader>

        <div className="space-y-4">
          {/* Who paid */}
          <div>
            <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">
              Paid by
            </h4>
            <div className="space-y-1">
              {expense.paidBy.map((p) => (
                <div key={p.userId} className="flex justify-between text-sm">
                  <span>{displayName(p.userId, p.name)}</span>
                  <span className="font-medium">{formatAmount(p.amount, currencyCode)}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Who owes */}
          <div>
            <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">
              Split between
            </h4>
            <div className="space-y-1">
              {expense.splits.map((s) => (
                <div key={s.userId} className="flex justify-between text-sm">
                  <span>{displayName(s.userId, s.name)}</span>
                  <span className="font-medium">{formatAmount(s.amount, currencyCode)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function SplitDetailDialog({
  expense,
  currencyCode,
  totalMembers,
  currentUserId,
}: {
  expense: ExpenseRow;
  currencyCode: string;
  totalMembers: number;
  currentUserId: string | undefined;
}) {
  const splitType = getSplitType(expense.splits, totalMembers);
  const displayName = (userId: string, name: string) => (userId === currentUserId ? "You" : name);
  const splitTotal = expense.splits.reduce((sum, s) => sum + s.amount, 0);

  return (
    <Dialog>
      <DialogTrigger
        render={
          <button className="text-muted-foreground underline decoration-dotted underline-offset-4 hover:text-foreground transition-colors cursor-pointer text-sm" />
        }
      >
        {splitType}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Split details</DialogTitle>
          <p className="text-muted-foreground">
            {expense.description} &middot; {formatAmount(expense.amount, currencyCode)}
          </p>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">
              Split type
            </h4>
            <p className="text-sm font-medium">{splitType}</p>
          </div>

          <hr className="border-border" />

          <div>
            <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">
              Amount per member
            </h4>
            <div className="space-y-2">
              {expense.splits.map((s) => (
                <div key={s.userId} className="flex justify-between text-sm">
                  <span>{displayName(s.userId, s.name)}</span>
                  <span className="font-medium">{formatAmount(s.amount, currencyCode)}</span>
                </div>
              ))}
            </div>
          </div>

          <hr className="border-border" />

          <div className="flex justify-between text-sm text-muted-foreground">
            <span>Total</span>
            <span className="font-medium">
              {formatAmount(splitTotal, currencyCode)} /{" "}
              {formatAmount(expense.amount, currencyCode)}
            </span>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function DebtCard({
  debt,
  currencyCode,
  groupId,
  currentUserId,
}: {
  debt: { fromUserId: string; fromName: string; toUserId: string; toName: string; amount: number };
  currencyCode: string;
  groupId: string;
  currentUserId: string | undefined;
}) {
  const queryClient = useQueryClient();
  const settleMutation = useMutation({
    mutationFn: async () => {
      const result = await createSettlement({
        data: {
          groupId,
          fromUserId: debt.fromUserId,
          toUserId: debt.toUserId,
          amount: debt.amount,
        },
      });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => {
      track("settlement_recorded");
      queryClient.invalidateQueries({ queryKey: balanceKeys.all });
      queryClient.invalidateQueries({ queryKey: groupDetailKeys.all });
      queryClient.invalidateQueries({ queryKey: groupKeys.all });
      toast.success("Settlement recorded");
    },
    onError: (err: Error) => {
      captureException(err, { source: "create_settlement", groupId });
      toast.error(err.message || "Failed to record settlement");
    },
  });

  const fromLabel = debt.fromUserId === currentUserId ? "You" : debt.fromName;
  const toLabel = debt.toUserId === currentUserId ? "You" : debt.toName;

  return (
    <Card>
      <CardContent className="p-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="font-medium">{fromLabel}</span>
          <ArrowRight className="h-4 w-4 text-muted-foreground" />
          <span className="font-medium">{toLabel}</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="font-semibold text-lg">{formatAmount(debt.amount, currencyCode)}</span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => settleMutation.mutate()}
            disabled={settleMutation.isPending}
          >
            {settleMutation.isPending ? "..." : "Mark as Paid"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
