import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Button, Skeleton, Drawer, DrawerContent } from "@rakoi/web-ui";
import { ArrowLeft } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CURRENCY_INFO } from "@rakoi/domain/constants";
import type { Currency } from "@rakoi/domain/constants";
import { useGroupDetail, groupDetailQueryOptions } from "@/hooks/use-group-detail";
import { groupDetailKeys } from "@/hooks/use-group-detail";
import { groupKeys } from "@/hooks/use-groups";
import { createExpense } from "@/server-functions/create-expense";
import { ExpenseForm, type ExpenseFormData } from "@/components/expense-form";
import { MembersDrawer } from "@/components/members-drawer";
import { track, captureException } from "@/lib/analytics";

export const Route = createFileRoute("/_authenticated/groups/$groupId/expenses/new")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(groupDetailQueryOptions(params.groupId)),
  component: AddExpensePage,
});

function formatSymbol(currencyCode: string): string {
  const info = CURRENCY_INFO[currencyCode as Currency];
  return info?.symbol ?? currencyCode;
}

function AddExpensePage() {
  const { groupId } = Route.useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [showMembers, setShowMembers] = useState(false);
  const { data: response, isPending: isLoading } = useGroupDetail(groupId);

  const createExpenseMutation = useMutation({
    mutationFn: async (data: {
      groupId: string;
      description: string;
      amount: number;
      splitType: string;
      payers: { memberId: string; amount: number }[];
      splits: { memberId: string; amount: number; extraAmount?: number }[];
    }) => {
      const result = await createExpense({ data });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: (_data, variables) => {
      track("expense_created", {
        splitMode: variables.splitType,
        payerCount: variables.payers.length,
        splitMemberCount: variables.splits.length,
      });
      queryClient.invalidateQueries({ queryKey: groupDetailKeys.all });
      queryClient.invalidateQueries({ queryKey: groupKeys.all });
      queryClient.invalidateQueries({ queryKey: ["group-balances", groupId] });
      toast.success("Expense added");
      navigate({ to: "/groups/$groupId", params: { groupId } });
    },
    onError: (err: Error) => {
      captureException(err, { source: "create_expense", groupId });
      toast.error(err.message || "Failed to add expense");
    },
  });

  if (isLoading || !response?.data) {
    return (
      <div className="container mx-auto px-4 py-8 max-w-2xl space-y-4">
        <Skeleton className="h-10 w-1/3" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  const { group, members, currentMemberId } = response.data;
  const currencySymbol = formatSymbol(group.currencyCode);

  const formMembers = members.map((m) => ({ memberId: m.id, displayName: m.displayName }));

  const handleSubmit = (data: ExpenseFormData) => {
    createExpenseMutation.mutate({
      groupId,
      ...data,
    });
  };

  return (
    <div className="container mx-auto px-4 py-8 max-w-2xl">
      <div className="flex items-center gap-2 mb-6">
        <Link to="/groups/$groupId" params={{ groupId }}>
          <Button variant="ghost" size="icon-sm">
            <ArrowLeft />
          </Button>
        </Link>
        <h1 className="font-display font-bold text-xl text-fg tracking-tight">Add Expense</h1>
      </div>

      <ExpenseForm
        members={formMembers}
        currencySymbol={currencySymbol}
        currentMemberId={currentMemberId}
        isPending={createExpenseMutation.isPending}
        submitLabel="Save Expense"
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
