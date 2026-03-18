import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import {
  Button,
  Card,
  CardContent,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
  DialogClose,
  DialogDescription,
  Input,
  Label,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
} from "@rakoi/web-ui";
import {
  ArrowLeft,
  ArrowRight,
  Info,
  Pencil,
  Bell,
  Check,
  X,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Layers,
} from "lucide-react";
import { queryOptions, useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { CURRENCY_INFO, PAYMENT_METHODS, PAYMENT_STATUSES } from "@rakoi/domain/constants";
import type { Currency, PaymentMethod } from "@rakoi/domain/constants";
import {
  getGroupBalances,
  type ExpenseRow,
  type SimplifiedDebt,
  type SettlementRow,
  type PaymentRow,
} from "@/server-functions/get-group-balances";
import { createSettlement } from "@/server-functions/create-settlement";
import { createPayment } from "@/server-functions/create-payment";
import { confirmPayment } from "@/server-functions/confirm-payment";
import { disputePayment } from "@/server-functions/dispute-payment";
import { sendReminder } from "@/server-functions/collections";
import { payAllSettlements } from "@/server-functions/pay-all-settlements";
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

const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  [PAYMENT_METHODS.YAPE]: "Yape",
  [PAYMENT_METHODS.PLIN]: "Plin",
  [PAYMENT_METHODS.CASH]: "Cash",
  [PAYMENT_METHODS.TRANSFER]: "Transfer",
  [PAYMENT_METHODS.OTHER]: "Other",
};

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

  // Pending payments awaiting current user's confirmation (they are the creditor)
  const pendingPayments = settlements.flatMap((s) =>
    s.creditorId === currentMemberId
      ? s.payments
          .filter((p) => p.status === PAYMENT_STATUSES.PAYMENT_SUBMITTED)
          .map((p) => ({ ...p, settlement: s }))
      : [],
  );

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

      {/* Pending Actions */}
      {pendingPayments.length > 0 && (
        <section className="mb-8">
          <h2 className="font-display font-bold text-base text-fg mb-3">
            Pending Confirmations ({pendingPayments.length})
          </h2>
          <div className="space-y-3">
            {pendingPayments.map((p) => (
              <PendingPaymentCard
                key={p.id}
                payment={p}
                settlement={p.settlement}
                currencyCode={currencyCode}
                currentMemberId={currentMemberId}
                groupId={groupId}
              />
            ))}
          </div>
        </section>
      )}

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

      {/* Accumulated Debts — pay-all/pay-latest */}
      <AccumulatedDebtsSection
        settlements={settlements}
        currencyCode={currencyCode}
        groupId={groupId}
        currentMemberId={currentMemberId}
      />

      {/* Settlement History */}
      {settlements.length > 0 && (
        <section>
          <h2 className="font-display font-bold text-base text-fg mb-3">Settlement History</h2>
          <div className="space-y-3">
            {settlements.map((settlement) => (
              <SettlementCard
                key={settlement.id}
                settlement={settlement}
                currencyCode={currencyCode}
                currentMemberId={currentMemberId}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function AccumulatedDebtsSection({
  settlements,
  currencyCode,
  groupId,
  currentMemberId,
}: {
  settlements: SettlementRow[];
  currencyCode: string;
  groupId: string;
  currentMemberId: string | undefined;
}) {
  const queryClient = useQueryClient();
  // Group outstanding settlements by creditor where current user is debtor
  const outstandingByCreditor = new Map<
    string,
    { creditorId: string; creditorName: string; settlements: SettlementRow[]; total: number }
  >();

  for (const s of settlements) {
    if (s.debtorId !== currentMemberId) continue;
    if (s.remainingAmount <= 0) continue;

    const existing = outstandingByCreditor.get(s.creditorId);
    if (existing) {
      existing.settlements.push(s);
      existing.total += s.remainingAmount;
    } else {
      outstandingByCreditor.set(s.creditorId, {
        creditorId: s.creditorId,
        creditorName: s.creditorName,
        settlements: [s],
        total: s.remainingAmount,
      });
    }
  }

  if (outstandingByCreditor.size === 0) return null;

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: balanceKeys.all });
    queryClient.invalidateQueries({ queryKey: groupDetailKeys.all });
    queryClient.invalidateQueries({ queryKey: groupKeys.all });
  };

  return (
    <section className="mb-8">
      <h2 className="font-display font-bold text-base text-fg mb-3">
        <Layers className="inline size-4 mr-1.5 text-fg-muted" />
        Accumulated Debts
      </h2>
      <div className="space-y-3">
        {Array.from(outstandingByCreditor.values()).map((group) => (
          <AccumulatedDebtCard
            key={group.creditorId}
            group={group}
            currencyCode={currencyCode}
            groupId={groupId}
            invalidateAll={invalidateAll}
          />
        ))}
      </div>
    </section>
  );
}

function AccumulatedDebtCard({
  group: debtGroup,
  currencyCode,
  groupId,
  invalidateAll,
}: {
  group: {
    creditorId: string;
    creditorName: string;
    settlements: SettlementRow[];
    total: number;
  };
  currencyCode: string;
  groupId: string;
  invalidateAll: () => void;
}) {
  const [payMethod, setPayMethod] = useState<string>("");
  const [showPayOptions, setShowPayOptions] = useState(false);

  const payAllMutation = useMutation({
    mutationFn: async (mode: "all" | "latest") => {
      if (!payMethod) throw new Error("Select a payment method");
      const result = await payAllSettlements({
        data: {
          groupId,
          creditorId: debtGroup.creditorId,
          method: payMethod,
          mode,
        },
      });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: (data, mode) => {
      track(mode === "all" ? "pay_all_settlements" : "pay_latest_settlement");
      invalidateAll();
      toast.success(
        `${data?.payments} payment${(data?.payments ?? 0) > 1 ? "s" : ""} submitted — awaiting confirmation`,
      );
      setShowPayOptions(false);
      setPayMethod("");
    },
    onError: (err: Error) => {
      captureException(err, { source: "pay_all_settlements", groupId });
      toast.error(err.message || "Failed to submit payments");
    },
  });

  const latestSettlement = debtGroup.settlements[0];

  return (
    <Card>
      <CardContent className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-fg">You owe {debtGroup.creditorName}</p>
            <p className="font-display font-bold text-base text-gold-400">
              {formatAmount(debtGroup.total, currencyCode)}
            </p>
          </div>
          <span className="text-xs text-fg-muted">
            {debtGroup.settlements.length} period{debtGroup.settlements.length > 1 ? "s" : ""}
          </span>
        </div>

        {/* Per-period breakdown */}
        <div className="space-y-1">
          {debtGroup.settlements.map((s) => (
            <div key={s.id} className="flex items-center justify-between text-xs">
              <span className="text-fg-muted">
                {new Date(s.createdAt).toLocaleDateString("es-PE", {
                  month: "short",
                  day: "numeric",
                })}
              </span>
              <span className="text-fg-secondary">
                {formatAmount(s.remainingAmount, currencyCode)}
                {s.status === "partially_paid" && (
                  <span className="text-fg-muted ml-1">
                    of {formatAmount(s.originalAmount, currencyCode)}
                  </span>
                )}
              </span>
            </div>
          ))}
        </div>

        <hr className="border-border" />

        {!showPayOptions ? (
          <div className="flex gap-2">
            <Button variant="positive" size="sm" onClick={() => setShowPayOptions(true)}>
              Pay All {formatAmount(debtGroup.total, currencyCode)}
            </Button>
            {debtGroup.settlements.length > 1 && latestSettlement && (
              <Button variant="outline" size="sm" onClick={() => setShowPayOptions(true)}>
                Pay Latest {formatAmount(latestSettlement.remainingAmount, currencyCode)}
              </Button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div>
              <p className="text-xs text-fg-secondary mb-1.5">Payment method:</p>
              <div className="flex flex-wrap gap-2">
                {Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => (
                  <Button
                    key={value}
                    variant={payMethod === value ? "default" : "outline"}
                    size="sm"
                    onClick={() => setPayMethod(value)}
                  >
                    {label}
                  </Button>
                ))}
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                variant="positive"
                size="sm"
                onClick={() => payAllMutation.mutate("all")}
                disabled={payAllMutation.isPending || !payMethod}
              >
                {payAllMutation.isPending
                  ? "..."
                  : `Pay All ${formatAmount(debtGroup.total, currencyCode)}`}
              </Button>
              {debtGroup.settlements.length > 1 && latestSettlement && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => payAllMutation.mutate("latest")}
                  disabled={payAllMutation.isPending || !payMethod}
                >
                  Pay Latest
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setShowPayOptions(false);
                  setPayMethod("");
                }}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}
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
  const isDebtor = debt.fromMemberId === currentMemberId;

  const [paymentOpen, setPaymentOpen] = useState(false);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState<string>("");
  const [payNote, setPayNote] = useState("");

  const resetForm = () => {
    setPayAmount("");
    setPayMethod("");
    setPayNote("");
  };

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: balanceKeys.all });
    queryClient.invalidateQueries({ queryKey: groupDetailKeys.all });
    queryClient.invalidateQueries({ queryKey: groupKeys.all });
  };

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

  // Step 1: Create settlement, Step 2: Create payment against it
  const payMutation = useMutation({
    mutationFn: async () => {
      const amountCentimos = Math.round(parseFloat(payAmount) * 100);
      if (isNaN(amountCentimos) || amountCentimos <= 0) throw new Error("Invalid amount");
      if (!payMethod) throw new Error("Select a payment method");

      // Create the settlement (debt record)
      const settlementResult = await createSettlement({
        data: {
          groupId,
          debtorId: debt.fromMemberId,
          creditorId: debt.toMemberId,
          amount: debt.amount,
        },
      });
      if (settlementResult.error) throw new Error(settlementResult.error.message);
      const settlement = settlementResult.data!;

      // Create the payment against it
      const paymentResult = await createPayment({
        data: {
          settlementId: settlement.id,
          amount: amountCentimos,
          method: payMethod,
          note: payNote || undefined,
        },
      });
      if (paymentResult.error) throw new Error(paymentResult.error.message);
      return paymentResult.data;
    },
    onSuccess: () => {
      track(isCreditor ? "creditor_marked_paid" : "payment_submitted");
      invalidateAll();
      toast.success(isCreditor ? "Marked as paid" : "Payment submitted — awaiting confirmation");
      setPaymentOpen(false);
      resetForm();
    },
    onError: (err: Error) => {
      captureException(err, { source: "create_payment", groupId });
      toast.error(err.message || "Failed to record payment");
    },
  });

  const fromLabel = debt.fromMemberId === currentMemberId ? "You" : debt.fromName;
  const toLabel = debt.toMemberId === currentMemberId ? "You" : debt.toName;
  const defaultAmount = (debt.amount / 100).toFixed(2);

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
          <Dialog
            open={paymentOpen}
            onOpenChange={(open) => {
              setPaymentOpen(open);
              if (open) {
                setPayAmount(defaultAmount);
              } else {
                resetForm();
              }
            }}
          >
            <DialogTrigger
              render={
                <Button variant="positive" size="sm">
                  {isCreditor ? "Mark Paid" : isDebtor ? "Pay" : "Mark Paid"}
                </Button>
              }
            />
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{isCreditor ? "Mark as Paid" : "Submit Payment"}</DialogTitle>
                <DialogDescription>
                  {isCreditor
                    ? `Confirm that ${fromLabel} paid you`
                    : `Record your payment to ${toLabel}`}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4">
                <div>
                  <Label htmlFor="pay-amount">Amount</Label>
                  <Input
                    id="pay-amount"
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={defaultAmount}
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    placeholder={defaultAmount}
                  />
                  <p className="text-xs text-fg-muted mt-1">
                    Max: {formatAmount(debt.amount, currencyCode)}
                  </p>
                </div>

                <div>
                  <Label>Payment Method</Label>
                  <div className="flex flex-wrap gap-2 mt-1.5">
                    {Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => (
                      <Button
                        key={value}
                        variant={payMethod === value ? "default" : "outline"}
                        size="sm"
                        onClick={() => setPayMethod(value)}
                      >
                        {label}
                      </Button>
                    ))}
                  </div>
                </div>

                <div>
                  <Label htmlFor="pay-note">Note (optional)</Label>
                  <Textarea
                    id="pay-note"
                    value={payNote}
                    onChange={(e) => setPayNote(e.target.value)}
                    placeholder="e.g., Sent via Yape at 3pm"
                    rows={2}
                  />
                </div>
              </div>

              <DialogFooter>
                <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
                <Button
                  variant="positive"
                  onClick={() => payMutation.mutate()}
                  disabled={payMutation.isPending || !payMethod || !payAmount}
                >
                  {payMutation.isPending
                    ? "..."
                    : isCreditor
                      ? "Confirm Payment"
                      : "Submit Payment"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </CardContent>
    </Card>
  );
}

function PendingPaymentCard({
  payment,
  currencyCode,
  currentMemberId,
  groupId,
}: {
  payment: PaymentRow;
  settlement: SettlementRow;
  currencyCode: string;
  currentMemberId: string | undefined;
  groupId: string;
}) {
  const queryClient = useQueryClient();
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [disputeReason, setDisputeReason] = useState("");

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: balanceKeys.all });
    queryClient.invalidateQueries({ queryKey: groupDetailKeys.all });
    queryClient.invalidateQueries({ queryKey: groupKeys.all });
  };

  const confirmMutation = useMutation({
    mutationFn: async () => {
      const result = await confirmPayment({ data: { paymentId: payment.id } });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => {
      track("payment_confirmed");
      invalidateAll();
      toast.success("Payment confirmed");
    },
    onError: (err: Error) => {
      captureException(err, { source: "confirm_payment", groupId });
      toast.error(err.message || "Failed to confirm payment");
    },
  });

  const disputeMutation = useMutation({
    mutationFn: async () => {
      const result = await disputePayment({
        data: { paymentId: payment.id, reason: disputeReason || undefined },
      });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => {
      track("payment_disputed");
      invalidateAll();
      toast.success("Payment disputed");
      setDisputeOpen(false);
      setDisputeReason("");
    },
    onError: (err: Error) => {
      captureException(err, { source: "dispute_payment", groupId });
      toast.error(err.message || "Failed to dispute payment");
    },
  });

  const submitterName = payment.submittedBy === currentMemberId ? "You" : payment.submitterName;

  return (
    <Card className="border-gold-400/30">
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-fg">
              {submitterName} says they paid{" "}
              <span className="font-display font-bold text-accent">
                {formatAmount(payment.amount, currencyCode)}
              </span>
            </p>
            <p className="text-xs text-fg-muted">
              via {PAYMENT_METHOD_LABELS[payment.method as PaymentMethod] ?? payment.method}
              {payment.note && ` — "${payment.note}"`}
            </p>
            <p className="text-xs text-fg-muted">{formatDate(payment.createdAt)}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="positive"
              size="sm"
              onClick={() => confirmMutation.mutate()}
              disabled={confirmMutation.isPending}
            >
              <Check className="size-3.5" />
              Confirm
            </Button>
            <Dialog open={disputeOpen} onOpenChange={setDisputeOpen}>
              <DialogTrigger render={<Button variant="outline" size="sm" />}>
                <X className="size-3.5" />
                Dispute
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Dispute Payment</DialogTitle>
                  <DialogDescription>
                    {submitterName} says they paid {formatAmount(payment.amount, currencyCode)}. If
                    you didn't receive this, dispute it.
                  </DialogDescription>
                </DialogHeader>
                <div>
                  <Label htmlFor="dispute-reason">Reason (optional)</Label>
                  <Textarea
                    id="dispute-reason"
                    value={disputeReason}
                    onChange={(e) => setDisputeReason(e.target.value)}
                    placeholder="e.g., I didn't receive this transfer"
                    rows={2}
                  />
                </div>
                <DialogFooter>
                  <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
                  <Button
                    variant="destructive"
                    onClick={() => disputeMutation.mutate()}
                    disabled={disputeMutation.isPending}
                  >
                    {disputeMutation.isPending ? "..." : "Dispute Payment"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function PaymentStatusIcon({ status }: { status: string }) {
  switch (status) {
    case PAYMENT_STATUSES.CONFIRMED:
      return <CheckCircle2 className="size-3.5 text-positive" />;
    case PAYMENT_STATUSES.DISPUTED:
      return <AlertTriangle className="size-3.5 text-negative" />;
    default:
      return <Clock className="size-3.5 text-gold-400" />;
  }
}

function SettlementCard({
  settlement,
  currencyCode,
  currentMemberId,
}: {
  settlement: SettlementRow;
  currencyCode: string;
  currentMemberId: string | undefined;
}) {
  const debtorName = settlement.debtorId === currentMemberId ? "You" : settlement.debtorName;
  const creditorName = settlement.creditorId === currentMemberId ? "You" : settlement.creditorName;
  const paidAmount = settlement.originalAmount - settlement.remainingAmount;
  const progressPct =
    settlement.originalAmount > 0 ? (paidAmount / settlement.originalAmount) * 100 : 0;

  return (
    <Card>
      <CardContent className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-fg">
              {debtorName} <ArrowRight className="inline size-3 text-fg-muted" /> {creditorName}
            </span>
          </div>
          <span className="text-xs font-medium text-fg-muted capitalize">
            {settlement.status.replace("_", " ")}
          </span>
        </div>

        <div className="flex items-center justify-between text-xs">
          <span className="text-fg-secondary">
            {formatAmount(settlement.originalAmount, currencyCode)} total
          </span>
          {settlement.remainingAmount > 0 && (
            <span className="text-fg-muted">
              {formatAmount(settlement.remainingAmount, currencyCode)} remaining
            </span>
          )}
        </div>

        {/* Progress bar */}
        <div className="h-1.5 bg-bg-secondary rounded-full overflow-hidden">
          <div
            className="h-full bg-positive rounded-full transition-all"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Payments list */}
        {settlement.payments.length > 0 && (
          <div className="space-y-1.5 pt-1">
            {settlement.payments.map((p) => (
              <div key={p.id} className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5">
                  <PaymentStatusIcon status={p.status} />
                  <span className="text-fg-secondary">{formatAmount(p.amount, currencyCode)}</span>
                  <span className="text-fg-muted">
                    {PAYMENT_METHOD_LABELS[p.method as PaymentMethod] ?? p.method}
                  </span>
                </div>
                <span className="text-fg-muted">{formatDate(p.createdAt)}</span>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
