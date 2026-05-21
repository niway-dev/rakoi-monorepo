import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { useTranslations } from "@rakoi/i18n";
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
import { api } from "@/lib/api-client";
import { ExpenseForm, type ExpenseFormData } from "@/components/expense-form";
import { MembersDrawer } from "@/components/members-drawer";
import { captureException } from "@/lib/analytics";

const balancesQueryOptions = (groupId: string) =>
  queryOptions({
    queryKey: ["group-balances", groupId],
    queryFn: () => api.groups.getBalances({ groupId }),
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
  const t = useTranslations("expenses");
  const tCommon = useTranslations("common");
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
      const result = await api.groups.deleteExpense({ expenseId, groupId });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: groupDetailKeys.all });
      queryClient.invalidateQueries({ queryKey: groupKeys.all });
      queryClient.invalidateQueries({ queryKey: ["group-balances"] });
      toast.success(t("deleted"));
      navigate({ to: "/groups/$groupId", params: { groupId } });
    },
    onError: (err: Error) => {
      captureException(err, { source: "delete_expense", groupId, expenseId });
      toast.error(err.message || t("deleteFailed"));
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
      const result = await api.groups.updateExpense({
        ...data,
        splitType: data.splitType as "even" | "amounts" | "extras" | undefined,
      });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: groupDetailKeys.all });
      queryClient.invalidateQueries({ queryKey: groupKeys.all });
      queryClient.invalidateQueries({ queryKey: ["group-balances"] });
      toast.success(t("updated"));
      navigate({ to: "/groups/$groupId", params: { groupId } });
    },
    onError: (err: Error) => {
      captureException(err, { source: "update_expense", groupId, expenseId });
      toast.error(err.message || t("updateFailed"));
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
          <h1 className="font-display font-bold text-xl text-fg tracking-tight">{t("notFound")}</h1>
        </div>
        <Card>
          <CardContent className="p-8 text-center">
            <p className="text-fg-secondary">{t("notFoundDesc")}</p>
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
          <h1 className="font-display font-bold text-xl text-fg tracking-tight">
            {t("editTitle")}
          </h1>
        </div>
        <Dialog>
          <DialogTrigger
            render={
              <Button
                variant="destructive"
                size="sm"
                data-testid="expense-delete-trigger"
                disabled={deleteExpenseMutation.isPending}
              >
                <Trash2 />
                {deleteExpenseMutation.isPending ? t("deleting") : t("deleteTitle")}
              </Button>
            }
          />
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("deleteTitle")}</DialogTitle>
              <DialogDescription>
                {t("deleteConfirm", { description: expense.description })}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose render={<Button variant="outline" />}>{tCommon("cancel")}</DialogClose>
              <Button
                variant="destructive"
                data-testid="expense-delete-confirm"
                onClick={() => deleteExpenseMutation.mutate()}
                disabled={deleteExpenseMutation.isPending}
              >
                {deleteExpenseMutation.isPending ? t("deleting") : tCommon("delete")}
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
        submitLabel={t("updateButton")}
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
              groupId={group.id}
              groupName={group.name}
              isAdmin={members.find((m) => m.id === currentMemberId)?.role === "admin"}
              onClose={() => setShowMembers(false)}
            />
          )}
        </DrawerContent>
      </Drawer>
    </div>
  );
}
