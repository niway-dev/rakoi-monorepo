import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  Button,
  Card,
  CardContent,
  Input,
  Label,
  Textarea,
  Checkbox,
  Skeleton,
} from "@raiko/web-ui";
import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CURRENCY_INFO } from "@raiko/domain/constants";
import type { Currency } from "@raiko/domain/constants";
import { useGroupDetail, groupDetailQueryOptions } from "@/hooks/use-group-detail";
import { groupDetailKeys } from "@/hooks/use-group-detail";
import { groupKeys } from "@/hooks/use-groups";
import { createExpense } from "@/server-functions/create-expense";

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
  const { data: response, isPending: isLoading } = useGroupDetail(groupId);

  const [amountStr, setAmountStr] = useState("");
  const [description, setDescription] = useState("");
  const [selectedPayers, setSelectedPayers] = useState<Set<string>>(new Set());
  const [payerAmounts, setPayerAmounts] = useState<Record<string, string>>({});

  const createExpenseMutation = useMutation({
    mutationFn: async (data: {
      groupId: string;
      description: string;
      amount: number;
      payers: { userId: string; amount: number }[];
    }) => {
      const result = await createExpense({ data });
      if (result.error) throw new Error(result.error.message);
      return result.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: groupDetailKeys.all });
      queryClient.invalidateQueries({ queryKey: groupKeys.all });
      toast.success("Expense added");
      navigate({ to: "/groups/$groupId", params: { groupId } });
    },
    onError: (err: Error) => {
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

  const { group, members } = response.data;
  const currencySymbol = formatSymbol(group.currencyCode);
  const context = Route.useRouteContext();
  const currentUserId = context.session?.user?.id;

  // Initialize current user as default payer if no payers selected
  if (selectedPayers.size === 0 && currentUserId) {
    selectedPayers.add(currentUserId);
  }

  const amountCentimos = Math.round(Number.parseFloat(amountStr || "0") * 100);
  const isMultiPayer = selectedPayers.size > 1;

  const togglePayer = (userId: string) => {
    const next = new Set(selectedPayers);
    if (next.has(userId)) {
      if (next.size > 1) next.delete(userId);
    } else {
      next.add(userId);
    }
    setSelectedPayers(next);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim() || amountCentimos <= 0) return;

    let payers: { userId: string; amount: number }[];

    if (isMultiPayer) {
      payers = Array.from(selectedPayers).map((userId) => ({
        userId,
        amount: Math.round(Number.parseFloat(payerAmounts[userId] || "0") * 100),
      }));
      const total = payers.reduce((s, p) => s + p.amount, 0);
      if (total !== amountCentimos) {
        toast.error("Payer amounts must equal the total");
        return;
      }
    } else {
      const payerId = Array.from(selectedPayers)[0]!;
      payers = [{ userId: payerId, amount: amountCentimos }];
    }

    createExpenseMutation.mutate({
      groupId,
      description: description.trim(),
      amount: amountCentimos,
      payers,
    });
  };

  const splitPreview =
    amountCentimos > 0 && members.length > 0
      ? `${currencySymbol}${(amountCentimos / 100 / members.length).toFixed(2)} each (${members.length} members)`
      : null;

  return (
    <div className="container mx-auto px-4 py-8 max-w-2xl">
      {/* Header */}
      <div className="flex items-center gap-3 mb-8">
        <Link to="/groups/$groupId" params={{ groupId }}>
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <h1 className="text-3xl font-bold">Add Expense</h1>
      </div>

      <form onSubmit={handleSubmit}>
        <Card className="mb-6">
          <CardContent className="p-6 space-y-6">
            {/* Amount */}
            <div className="space-y-2">
              <Label htmlFor="amount">Amount</Label>
              <div className="flex items-center gap-2">
                <span className="text-lg font-medium text-muted-foreground w-10">
                  {currencySymbol}
                </span>
                <Input
                  id="amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  placeholder="0.00"
                  value={amountStr}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                    setAmountStr(e.target.value)
                  }
                  className="text-2xl font-bold"
                />
              </div>
            </div>

            {/* Description */}
            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                placeholder="What was this expense for?"
                value={description}
                onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) =>
                  setDescription(e.target.value)
                }
                maxLength={500}
                rows={2}
              />
            </div>

            {/* Receipt placeholder */}
            <div className="space-y-2">
              <Label>Receipt (optional)</Label>
              <div className="border-2 border-dashed border-border rounded-lg p-8 text-center text-muted-foreground">
                <p className="text-sm">Image upload coming soon</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Who paid */}
        <Card className="mb-6">
          <CardContent className="p-6 space-y-4">
            <Label>Who paid?</Label>
            <div className="space-y-3">
              {members.map((member) => {
                const isSelected = selectedPayers.has(member.userId);
                const displayName =
                  member.userId === currentUserId ? `You (${member.name})` : member.name;
                return (
                  <div key={member.userId} className="flex items-center gap-3">
                    <Checkbox
                      checked={isSelected}
                      onCheckedChange={() => togglePayer(member.userId)}
                    />
                    <span className="flex-1">{displayName}</span>
                    {isMultiPayer && isSelected && (
                      <div className="flex items-center gap-1 w-32">
                        <span className="text-sm text-muted-foreground">{currencySymbol}</span>
                        <Input
                          type="number"
                          step="0.01"
                          min="0"
                          placeholder="0.00"
                          value={payerAmounts[member.userId] || ""}
                          onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                            setPayerAmounts((prev) => ({
                              ...prev,
                              [member.userId]: e.target.value,
                            }))
                          }
                          className="h-8 text-sm"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* Split preview */}
        <Card className="mb-6">
          <CardContent className="p-6">
            <Label>Split between</Label>
            <p className="text-sm text-muted-foreground mt-1">
              Equal split among all active members
            </p>
            {splitPreview && <p className="text-sm font-medium mt-2">{splitPreview}</p>}
          </CardContent>
        </Card>

        <Button
          type="submit"
          className="w-full"
          size="lg"
          disabled={createExpenseMutation.isPending || !description.trim() || amountCentimos <= 0}
        >
          {createExpenseMutation.isPending ? "Saving..." : "Save Expense"}
        </Button>
      </form>
    </div>
  );
}
