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
import { ArrowLeft, ArrowRight, Info, Pencil, Bell } from "lucide-react";
import { queryOptions, useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { CURRENCY_INFO } from "@rakoi/domain/constants";
import type { Currency } from "@rakoi/domain/constants";
import {
  getGroupBalances,
  type ExpenseRow,
  type SimplifiedDebt,
} from "@/server-functions/get-group-balances";
import { createSettlement } from "@/server-functions/create-settlement";
import { sendReminder } from "@/server-functions/collections";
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

  if (isPending || !response?.data) {
    return (
      <div className="container mx-auto px-4 py-8 max-w-4xl space-y-4">
        <Skeleton className="h-10 w-1/3" />
        <Skeleton className="h-64" />
        <Skeleton className="h-48" />
      </div>
    );
  }

  const {
    currentMemberId,
    currencyCode,
    totalExpenses,
    expenses,
    memberBreakdown,
    simplifiedDebts,
    settlements,
  } = response.data;

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      {/* Header */}
      <div className="flex items-center gap-2 mb-6">
        <Link to="/groups/$groupId" params={{ groupId }}>
          <Button variant="ghost" size="icon-sm">
            <ArrowLeft />
          </Button>
        </Link>
        <h1 className="font-display font-bold text-xl text-fg tracking-tight">Balance Details</h1>
      </div>

      {/* All Expenses */}
      <section className="mb-8">
        <h2 className="font-display font-bold text-base text-fg mb-3">All Expenses</h2>
        {expenses.length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center">
              <p className="text-fg-secondary text-xs">No expenses yet</p>
            </CardContent>
          </Card>
        ) : (
          <Card className="overflow-hidden">
            <Table className="table-fixed">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-18">Date</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead className="w-22.5 text-right">Amount</TableHead>
                  <TableHead className="w-25">Paid by</TableHead>
                  <TableHead className="w-25">Split</TableHead>
                  <TableHead className="w-18" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {expenses.map((expense) => (
                  <TableRow key={expense.id}>
                    <TableCell className="text-fg-muted">{formatDate(expense.createdAt)}</TableCell>
                    <TableCell className="text-fg truncate" title={expense.description}>
                      {expense.description}
                    </TableCell>
                    <TableCell className="text-right font-display font-bold text-accent">
                      {formatAmount(expense.amount, currencyCode)}
                    </TableCell>
                    <TableCell className="text-fg-secondary">
                      {expense.paidBy
                        .map((p) => (p.memberId === currentMemberId ? "You" : p.displayName))
                        .join(", ")}
                    </TableCell>
                    <TableCell>
                      <SplitDetailDialog
                        expense={expense}
                        currencyCode={currencyCode}
                        totalMembers={memberBreakdown.length}
                        currentMemberId={currentMemberId}
                      />
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Link
                          to="/groups/$groupId/expenses/$expenseId/edit"
                          params={{ groupId, expenseId: expense.id }}
                        >
                          <Button variant="ghost" size="icon-sm">
                            <Pencil />
                          </Button>
                        </Link>
                        <ExpenseDetailDialog
                          expense={expense}
                          currencyCode={currencyCode}
                          currentMemberId={currentMemberId}
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                <TableRow>
                  <TableCell />
                  <TableCell className="text-fg-muted font-bold text-[11px] uppercase tracking-widest">
                    Total
                  </TableCell>
                  <TableCell className="text-right font-display font-bold text-gold-400">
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
              {memberBreakdown.map((member) => (
                <TableRow key={member.memberId}>
                  <TableCell className="text-fg font-medium">
                    {member.memberId === currentMemberId ? "You" : member.displayName}
                  </TableCell>
                  <TableCell className="text-right text-fg-secondary">
                    {formatAmount(member.totalPaid, currencyCode)}
                  </TableCell>
                  <TableCell className="text-right text-fg-secondary">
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
        <h2 className="font-display font-bold text-base text-fg mb-3">Settlements Needed</h2>
        {simplifiedDebts.length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center">
              <p className="text-fg-secondary text-xs">All settled!</p>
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
                currentMemberId={currentMemberId}
              />
            ))}
          </div>
        )}
      </section>

      {/* Settlement History */}
      {settlements.length > 0 && (
        <section>
          <h2 className="font-display font-bold text-base text-fg mb-3">Settlement History</h2>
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
                    <TableCell className="text-fg-muted">
                      {formatDate(settlement.createdAt)}
                    </TableCell>
                    <TableCell className="text-fg">
                      {settlement.fromMemberId === currentMemberId ? "You" : settlement.fromName}
                    </TableCell>
                    <TableCell className="text-fg">
                      {settlement.toMemberId === currentMemberId ? "You" : settlement.toName}
                    </TableCell>
                    <TableCell className="text-right font-display font-bold text-accent">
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

function ExpenseDetailDialog({
  expense,
  currencyCode,
  currentMemberId,
}: {
  expense: ExpenseRow;
  currencyCode: string;
  currentMemberId: string | undefined;
}) {
  const resolveName = (memberId: string, displayName: string) =>
    memberId === currentMemberId ? "You" : displayName;

  return (
    <Dialog>
      <DialogTrigger render={<Button variant="ghost" size="icon-sm" />}>
        <Info className="h-4 w-4" />
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{expense.description}</DialogTitle>
          <p className="text-fg-secondary">
            {formatDate(expense.createdAt)} &middot; {formatAmount(expense.amount, currencyCode)}
          </p>
        </DialogHeader>

        <div className="space-y-4">
          {/* Who paid */}
          <div>
            <h4 className="text-xs font-medium text-fg-secondary uppercase tracking-wide mb-2">
              Paid by
            </h4>
            <div className="space-y-1">
              {expense.paidBy.map((p) => (
                <div key={p.memberId} className="flex justify-between text-sm">
                  <span>{resolveName(p.memberId, p.displayName)}</span>
                  <span className="font-medium">{formatAmount(p.amount, currencyCode)}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Who owes */}
          <div>
            <h4 className="text-xs font-medium text-fg-secondary uppercase tracking-wide mb-2">
              Split between
            </h4>
            <div className="space-y-1">
              {expense.splits.map((s) => (
                <div key={s.memberId} className="flex justify-between text-sm">
                  <span>{resolveName(s.memberId, s.displayName)}</span>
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
  currentMemberId,
}: {
  expense: ExpenseRow;
  currencyCode: string;
  totalMembers: number;
  currentMemberId: string | undefined;
}) {
  const splitType = getSplitType(expense.splits, totalMembers);
  const resolveName = (memberId: string, displayName: string) =>
    memberId === currentMemberId ? "You" : displayName;
  const splitTotal = expense.splits.reduce((sum, s) => sum + s.amount, 0);

  return (
    <Dialog>
      <DialogTrigger
        render={
          <button className="text-accent bg-accent-muted border border-accent-border rounded-md px-2 py-0.5 text-xs font-medium hover:bg-accent/15 transition-colors cursor-pointer" />
        }
      >
        {splitType}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Split details</DialogTitle>
          <p className="text-fg-secondary text-sm">{expense.description}</p>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <h4 className="text-xs font-medium text-fg-secondary uppercase tracking-wide mb-1">
              Split type
            </h4>
            <p className="text-sm font-medium">{splitType}</p>
          </div>

          <hr className="border-border" />

          <div>
            <h4 className="text-xs font-medium text-fg-secondary uppercase tracking-wide mb-2">
              Amount per member
            </h4>
            <div className="space-y-2">
              {expense.splits.map((s) => (
                <div key={s.memberId} className="flex justify-between text-sm">
                  <span>{resolveName(s.memberId, s.displayName)}</span>
                  <span className="font-medium">{formatAmount(s.amount, currencyCode)}</span>
                </div>
              ))}
            </div>
          </div>

          <hr className="border-border" />

          <div className="flex justify-between text-sm text-fg-secondary">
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
  currentMemberId,
}: {
  debt: SimplifiedDebt;
  currencyCode: string;
  groupId: string;
  currentMemberId: string | undefined;
}) {
  const queryClient = useQueryClient();
  const isCreditor = debt.toMemberId === currentMemberId;

  const remindMutation = useMutation({
    mutationFn: async () => {
      const result = await sendReminder({
        data: {
          groupId,
          debtorMemberId: debt.fromMemberId,
          amount: debt.amount,
        },
      });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => {
      toast.success("Reminder sent");
    },
    onError: (err: Error) => {
      captureException(err, { source: "send_reminder", groupId });
      toast.error(err.message || "Failed to send reminder");
    },
  });

  const settleMutation = useMutation({
    mutationFn: async () => {
      const result = await createSettlement({
        data: {
          groupId,
          fromMemberId: debt.fromMemberId,
          toMemberId: debt.toMemberId,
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

  const fromLabel = debt.fromMemberId === currentMemberId ? "You" : debt.fromName;
  const toLabel = debt.toMemberId === currentMemberId ? "You" : debt.toName;

  return (
    <Card>
      <CardContent className="p-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <span className="size-7 rounded-md bg-negative-muted border border-negative-border flex items-center justify-center text-negative text-xs font-bold shrink-0">
            {fromLabel.charAt(0).toUpperCase()}
          </span>
          <span className="text-xs font-medium text-fg">{fromLabel}</span>
          <ArrowRight className="size-3.5 text-accent shrink-0" />
          <span className="size-7 rounded-md bg-positive-muted border border-positive-border flex items-center justify-center text-positive text-xs font-bold shrink-0">
            {toLabel.charAt(0).toUpperCase()}
          </span>
          <span className="text-xs font-medium text-fg">{toLabel}</span>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span className="font-display font-bold text-base text-gold-400">
            {formatAmount(debt.amount, currencyCode)}
          </span>
          {isCreditor && (
            <Button
              variant="outline"
              size="icon-sm"
              onClick={() => remindMutation.mutate()}
              disabled={remindMutation.isPending}
              title="Send reminder"
            >
              <Bell className="h-3.5 w-3.5" />
            </Button>
          )}
          <Button
            variant="positive"
            size="sm"
            onClick={() => settleMutation.mutate()}
            disabled={settleMutation.isPending}
          >
            {settleMutation.isPending ? "..." : "Mark Paid ✓"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
