import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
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
import { Pencil } from "lucide-react";
import { formatAmount } from "@/lib/format";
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

function SettledText({ net, currencyCode }: { net: number; currencyCode: string }) {
  if (net === 0) return <span className="text-fg-muted">{formatAmount(0, currencyCode)}</span>;
  if (net > 0) {
    return <span className="text-positive font-medium">+{formatAmount(net, currencyCode)}</span>;
  }
  return (
    <span className="text-accent font-medium">-{formatAmount(Math.abs(net), currencyCode)}</span>
  );
}

function StatusText({ balance, currencyCode }: { balance: number; currencyCode: string }) {
  if (balance === 0) return <span className="text-positive">Settled</span>;
  if (balance > 0) {
    return (
      <span className="text-accent font-display font-bold">
        Owed {formatAmount(balance, currencyCode)}
      </span>
    );
  }
  return (
    <span className="text-negative font-display font-bold">
      Owes {formatAmount(Math.abs(balance), currencyCode)}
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
  open,
  onOpenChange,
}: {
  expense: ExpenseRow;
  currencyCode: string;
  currentMemberId: string | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const resolveName = (memberId: string, displayName: string) =>
    memberId === currentMemberId ? "You" : displayName;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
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
  onClose: _onClose,
}: DetailsDrawerProps) {
  const [selectedExpense, setSelectedExpense] = useState<ExpenseRow | null>(null);

  return (
    <>
      <h2 className="font-display font-bold text-base text-fg mb-5">Details</h2>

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
                  <TableHead>Expense</TableHead>
                  <TableHead className="hidden md:table-cell">Paid by</TableHead>
                  <TableHead>Split</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {expenses.map((expense) => (
                  <TableRow
                    key={expense.id}
                    className="cursor-pointer hover:bg-surface-secondary/50"
                    onClick={() => setSelectedExpense(expense)}
                  >
                    <TableCell className="py-3 min-w-0">
                      <span className="text-fg font-medium text-sm block truncate">
                        {expense.description}
                      </span>
                      <div className="flex items-center gap-2 mt-1.5 md:mt-1">
                        <span className="text-[11px] text-fg-muted hidden md:inline">
                          {formatDate(expense.createdAt)}
                        </span>
                        <span className="md:hidden text-[11px] text-fg-secondary">
                          Paid by{" "}
                          <span className="font-medium text-fg">
                            {expense.paidBy
                              .map((p) => (p.memberId === currentMemberId ? "You" : p.displayName))
                              .join(", ")}
                          </span>
                        </span>
                      </div>
                      <div className="md:hidden text-[11px] text-fg-muted mt-1">
                        {formatDate(expense.createdAt)}
                      </div>
                    </TableCell>
                    <TableCell className="hidden md:table-cell text-fg-secondary">
                      {expense.paidBy
                        .map((p) => (p.memberId === currentMemberId ? "You" : p.displayName))
                        .join(", ")}
                    </TableCell>
                    <TableCell
                      className="text-fg-secondary text-sm align-middle"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <SplitDetailDialog
                        expense={expense}
                        currencyCode={currencyCode}
                        totalMembers={memberBreakdown.length}
                        currentMemberId={currentMemberId}
                      />
                      <span className="hidden md:inline ml-1.5">
                        · {expense.splits.length} members
                      </span>
                    </TableCell>
                    <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                      <Link
                        to="/groups/$groupId/expenses/$expenseId/edit"
                        params={{ groupId, expenseId: expense.id }}
                        className="inline-flex items-center gap-1 bg-accent-muted border border-accent-border rounded-md px-2 py-0.5 hover:bg-accent/15 transition-colors"
                      >
                        <span className="font-display font-bold text-accent text-sm md:text-base leading-none">
                          {formatAmount(expense.amount, currencyCode)}
                        </span>
                        <Pencil className="size-3 text-accent/60" />
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="flex items-center justify-between px-4 py-3 border-t border-border">
              <span className="text-fg-muted font-bold text-[11px] uppercase tracking-widest">
                Total
              </span>
              <span className="font-display font-bold text-lg text-gold-400">
                {formatAmount(totalExpenses, currencyCode)}
              </span>
            </div>
          </Card>
        )}

        {selectedExpense && (
          <ExpenseDetailDialog
            expense={selectedExpense}
            currencyCode={currencyCode}
            currentMemberId={currentMemberId}
            open={!!selectedExpense}
            onOpenChange={(open) => {
              if (!open) setSelectedExpense(null);
            }}
          />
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
                <TableHead className="text-right hidden md:table-cell">Spent</TableHead>
                <TableHead className="text-right hidden md:table-cell">Share</TableHead>
                <TableHead className="text-right hidden md:table-cell">Settled</TableHead>
                <TableHead className="text-right">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {[...memberBreakdown]
                .sort((a, b) => {
                  const priority = (bal: number) => (bal < 0 ? 0 : bal > 0 ? 1 : 2);
                  const diff = priority(a.balance) - priority(b.balance);
                  if (diff !== 0) return diff;
                  return Math.abs(b.balance) - Math.abs(a.balance);
                })
                .map((member) => (
                  <TableRow key={member.memberId}>
                    <TableCell className="py-3">
                      <span className="text-fg font-medium text-sm">
                        {member.memberId === currentMemberId ? "You" : member.displayName}
                      </span>
                      <div className="md:hidden text-[11px] mt-1.5 space-y-0.5">
                        <div className="text-fg-secondary">
                          Spent{" "}
                          <span className="text-accent font-medium">
                            {formatAmount(member.totalPaid, currencyCode)}
                          </span>
                        </div>
                        <div className="text-fg-secondary">
                          Fair share{" "}
                          <span className="font-medium text-fg">
                            {formatAmount(member.totalOwed, currencyCode)}
                          </span>
                        </div>
                        {(member.totalSent > 0 || member.totalReceived > 0) && (
                          <div className="text-fg-secondary">
                            Settled{" "}
                            <SettledText
                              net={member.totalSent - member.totalReceived}
                              currencyCode={currencyCode}
                            />
                          </div>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right text-accent hidden md:table-cell">
                      {formatAmount(member.totalPaid, currencyCode)}
                    </TableCell>
                    <TableCell className="text-right text-fg-secondary hidden md:table-cell">
                      {formatAmount(member.totalOwed, currencyCode)}
                    </TableCell>
                    <TableCell className="text-right hidden md:table-cell">
                      <SettledText
                        net={member.totalSent - member.totalReceived}
                        currencyCode={currencyCode}
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      <StatusText balance={member.balance} currencyCode={currencyCode} />
                    </TableCell>
                  </TableRow>
                ))}
            </TableBody>
          </Table>
        </Card>
      </section>
    </>
  );
}
