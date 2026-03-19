import { Link } from "@tanstack/react-router";
import {
  Button,
  Card,
  CardContent,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@rakoi/web-ui";
import { Pencil, Info } from "lucide-react";
import { CURRENCY_INFO } from "@rakoi/domain/constants";
import type { Currency } from "@rakoi/domain/constants";
import type { ExpenseRow, MemberBreakdown } from "@/server-functions/get-group-balances";

export type DetailsDrawerProps = {
  expenses: ExpenseRow[];
  memberBreakdown: MemberBreakdown[];
  totalExpenses: number;
  currencyCode: string;
  currentMemberId: string | undefined;
  groupId: string;
  onClose: () => void;
};

function formatAmount(amount: number, currencyCode: string): string {
  const info = CURRENCY_INFO[currencyCode as Currency];
  if (!info) return `${amount}`;
  const value = (amount / 100).toFixed(info.decimalPlaces);
  return `${info.symbol}${value}`;
}

function formatDate(date: Date): string {
  return new Date(date).toLocaleDateString("es-PE", {
    month: "short",
    day: "numeric",
  });
}

function getSplitType(splits: ExpenseRow["splits"], totalMembers: number): string {
  if (splits.length === 0) return "—";
  const firstAmount = splits[0]!.amount;
  const allEqual = splits.every((s) => s.amount === firstAmount);
  if (allEqual && splits.length === totalMembers) return "Equal (all)";
  if (allEqual) return "Equal (select)";
  return "Custom";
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

export function DetailsDrawer({
  expenses,
  memberBreakdown,
  totalExpenses,
  currencyCode,
  currentMemberId,
  groupId,
  onClose,
}: DetailsDrawerProps) {
  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative w-full max-h-[85vh] bg-surface border-t border-border shadow-xl rounded-t-2xl p-5 overflow-y-auto">
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-display font-bold text-base text-fg">Details</h2>
          <Button variant="ghost" size="icon-sm" onClick={onClose}>
            &times;
          </Button>
        </div>

        {/* All Expenses */}
        <section className="mb-6">
          <h3 className="font-display font-bold text-sm text-fg mb-3">All Expenses</h3>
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
                      <TableCell className="text-fg-muted">
                        {formatDate(expense.createdAt)}
                      </TableCell>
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
        <section>
          <h3 className="font-display font-bold text-sm text-fg mb-3">Member Breakdown</h3>
          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Member</TableHead>
                  <TableHead className="text-right">Paid</TableHead>
                  <TableHead className="text-right">Owed</TableHead>
                  <TableHead className="text-right">Settled</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {memberBreakdown.map((member) => {
                  const netSettled = member.totalSent - member.totalReceived;
                  return (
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
                      <TableCell className="text-right text-fg-secondary">
                        {netSettled === 0 ? (
                          <span className="text-fg-muted">—</span>
                        ) : netSettled > 0 ? (
                          <span className="text-positive">
                            +{formatAmount(netSettled, currencyCode)}
                          </span>
                        ) : (
                          <span className="text-accent">
                            -{formatAmount(Math.abs(netSettled), currencyCode)}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <BalanceText balance={member.balance} currencyCode={currencyCode} />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Card>
        </section>
      </div>
    </div>
  );
}
