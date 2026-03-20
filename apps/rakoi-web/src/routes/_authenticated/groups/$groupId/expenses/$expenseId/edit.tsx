import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import {
  Button,
  Card,
  CardContent,
  Skeleton,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogTrigger,
  DialogClose,
  Drawer,
  DrawerContent,
} from "@rakoi/web-ui";
import { ArrowLeft, Trash2 } from "lucide-react";
import { queryOptions, useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { CURRENCY_INFO } from "@rakoi/domain/constants";
import type { Currency } from "@rakoi/domain/constants";
import { useGroupDetail, groupDetailQueryOptions } from "@/hooks/use-group-detail";
import { groupDetailKeys } from "@/hooks/use-group-detail";
import { groupKeys } from "@/hooks/use-groups";
import { getGroupBalances } from "@/server-functions/get-group-balances";
import { updateExpense } from "@/server-functions/update-expense";
import { deleteExpense } from "@/server-functions/delete-expense";
import { ExpenseForm, type ExpenseFormData } from "@/components/expense-form";
import { MembersDrawer } from "@/components/members-drawer";
import { captureException } from "@/lib/analytics";

const balancesQueryOptions = (groupId: string) =>
  queryOptions({
    queryKey: ["group-balances", groupId],
    queryFn: () => getGroupBalances({ data: { groupId } }),
  });

export const Route = createFileRoute("/_authenticated/groups/$groupId/expenses/$expenseId/edit")({
  loader: ({ context, params }) =>
    Promise.all([
      context.queryClient.ensureQueryData(groupDetailQueryOptions(params.groupId)),
      context.queryClient.ensureQueryData(balancesQueryOptions(params.groupId)),
    ]),
  component: EditExpensePage,
});

function formatSymbol(currencyCode: string): string {
  const info = CURRENCY_INFO[currencyCode as Currency];
  return info?.symbol ?? currencyCode;
}

function EditExpensePage() {
  const { groupId, expenseId } = Route.useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [showMembers, setShowMembers] = useState(false);
  const { data: groupResponse, isPending: isGroupLoading } = useGroupDetail(groupId);
  const { data: balancesResponse, isPending: isBalancesLoading } = useQuery(
    balancesQueryOptions(groupId),
  );

  const deleteExpenseMutation = useMutation({
    mutationFn: async () => {
      const result = await deleteExpense({ data: { expenseId, groupId } });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: groupDetailKeys.all });
      queryClient.invalidateQueries({ queryKey: groupKeys.all });
      queryClient.invalidateQueries({ queryKey: ["group-balances"] });
      toast.success("Expense deleted");
      navigate({ to: "/groups/$groupId", params: { groupId } });
    },
    onError: (err: Error) => {
      captureException(err, { source: "delete_expense", groupId, expenseId });
      toast.error(err.message || "Failed to delete expense");
    },
  });

  const updateExpenseMutation = useMutation({
    mutationFn: async (data: {
      expenseId: string;
      groupId: string;
      description: string;
      amount: number;
      splitType: string;
      payers: { memberId: string; amount: number }[];
      splits: { memberId: string; amount: number; extraAmount?: number }[];
    }) => {
      const result = await updateExpense({ data });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: groupDetailKeys.all });
      queryClient.invalidateQueries({ queryKey: groupKeys.all });
      queryClient.invalidateQueries({ queryKey: ["group-balances"] });
      toast.success("Expense updated");
      navigate({ to: "/groups/$groupId", params: { groupId } });
    },
    onError: (err: Error) => {
      captureException(err, { source: "update_expense", groupId, expenseId });
      toast.error(err.message || "Failed to update expense");
    },
  });

  if (isGroupLoading || isBalancesLoading || !groupResponse?.data || !balancesResponse?.data) {
    return (
      <div className="container mx-auto px-4 py-8 max-w-2xl space-y-4">
        <Skeleton className="h-10 w-1/3" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  const { group, members, currentMemberId } = groupResponse.data;
  const currencySymbol = formatSymbol(group.currencyCode);
  const formMembers = members.map((m) => ({ memberId: m.id, displayName: m.displayName }));
  const expense = balancesResponse.data.expenses.find((e) => e.id === expenseId);

  if (!expense) {
    return (
      <div className="container mx-auto px-4 py-8 max-w-2xl">
        <div className="flex items-center gap-2 mb-6">
          <Link to="/groups/$groupId" params={{ groupId }}>
            <Button variant="ghost" size="icon-sm">
              <ArrowLeft />
            </Button>
          </Link>
          <h1 className="font-display font-bold text-xl text-fg tracking-tight">
            Expense Not Found
          </h1>
        </div>
        <Card>
          <CardContent className="p-8 text-center">
            <p className="text-fg-secondary">This expense could not be found.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const initialValues = {
    description: expense.description,
    amount: expense.amount,
    splitType: expense.splitType,
    payers: expense.paidBy.map((p) => ({ memberId: p.memberId, amount: p.amount })),
    splits: expense.splits.map((s) => ({
      memberId: s.memberId,
      amount: s.amount,
      extraAmount: s.extraAmount,
    })),
  };

  const handleSubmit = (data: ExpenseFormData) => {
    updateExpenseMutation.mutate({
      expenseId,
      groupId,
      ...data,
    });
  };

  return (
    <div className="container mx-auto px-4 py-8 max-w-2xl">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2">
          <Link to="/groups/$groupId" params={{ groupId }}>
            <Button variant="ghost" size="icon-sm">
              <ArrowLeft />
            </Button>
          </Link>
          <h1 className="font-display font-bold text-xl text-fg tracking-tight">Edit Expense</h1>
        </div>
        <Dialog>
          <DialogTrigger
            render={
              <Button variant="destructive" size="sm" disabled={deleteExpenseMutation.isPending}>
                <Trash2 />
                {deleteExpenseMutation.isPending ? "Deleting..." : "Delete"}
              </Button>
            }
          />
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Delete expense</DialogTitle>
              <DialogDescription>
                Are you sure you want to delete "{expense.description}"? This cannot be undone.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
              <Button
                variant="destructive"
                onClick={() => deleteExpenseMutation.mutate()}
                disabled={deleteExpenseMutation.isPending}
              >
                {deleteExpenseMutation.isPending ? "Deleting..." : "Delete"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <ExpenseForm
        members={formMembers}
        currencySymbol={currencySymbol}
        currentMemberId={currentMemberId}
        isPending={updateExpenseMutation.isPending}
        submitLabel="Update Expense"
        initialValues={initialValues}
        onSubmit={handleSubmit}
        onAddMember={() => setShowMembers(true)}
      />

      <Drawer open={showMembers} onOpenChange={setShowMembers} direction="right">
        <DrawerContent>
          {showMembers && (
            <MembersDrawer
              members={members}
              currencyCode={group.currencyCode}
              currentMemberId={currentMemberId}
              inviteCode={group.inviteCode}
              inviteMaxUses={group.inviteMaxUses}
              inviteUseCount={group.inviteUseCount}
              inviteExpiresAt={group.inviteExpiresAt}
              groupId={group.id}
              groupName={group.name}
              privacyMode={group.privacyMode as "open" | "private"}
              isAdmin={members.find((m) => m.id === currentMemberId)?.role === "admin"}
              onClose={() => setShowMembers(false)}
            />
          )}
        </DrawerContent>
      </Drawer>
    </div>
  );
}
