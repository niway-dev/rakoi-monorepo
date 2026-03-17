import { useState } from "react";
import { toast } from "sonner";
import { Button, Card, CardContent, Input, Label, Textarea, Checkbox } from "@rakoi/web-ui";

export type ExpenseFormData = {
  description: string;
  amount: number;
  payers: { memberId: string; amount: number }[];
  splits?: { memberId: string; amount: number }[];
};

type InitialValues = {
  description: string;
  amount: number;
  payers: { memberId: string; amount: number }[];
  splits: { memberId: string; amount: number }[];
};

type ExpenseFormProps = {
  members: { memberId: string; displayName: string }[];
  currencySymbol: string;
  currentMemberId: string | undefined;
  isPending: boolean;
  submitLabel: string;
  initialValues?: InitialValues;
  onSubmit: (data: ExpenseFormData) => void;
};

function detectSplitMode(
  splits: { memberId: string; amount: number }[],
  memberCount: number,
): "equal-all" | "equal-select" | "custom" {
  if (splits.length === 0) return "equal-all";
  const allEqual = splits.every((s) => s.amount === splits[0]!.amount);
  if (allEqual && splits.length === memberCount) return "equal-all";
  if (allEqual) return "equal-select";
  return "custom";
}

export function ExpenseForm({
  members,
  currencySymbol,
  currentMemberId,
  isPending,
  submitLabel,
  initialValues,
  onSubmit,
}: ExpenseFormProps) {
  const [amountStr, setAmountStr] = useState(() =>
    initialValues ? (initialValues.amount / 100).toFixed(2) : "",
  );
  const [description, setDescription] = useState(() => initialValues?.description ?? "");
  const [selectedPayers, setSelectedPayers] = useState<Set<string>>(() => {
    if (initialValues) {
      return new Set(initialValues.payers.map((p) => p.memberId));
    }
    return currentMemberId ? new Set([currentMemberId]) : new Set();
  });
  const [payerAmounts, setPayerAmounts] = useState<Record<string, string>>(() => {
    if (initialValues && initialValues.payers.length > 1) {
      return Object.fromEntries(
        initialValues.payers.map((p) => [p.memberId, (p.amount / 100).toFixed(2)]),
      );
    }
    return {};
  });
  const [splitMode, setSplitMode] = useState<"equal-all" | "equal-select" | "custom">(() => {
    if (initialValues) {
      return detectSplitMode(initialValues.splits, members.length);
    }
    return "equal-all";
  });
  const [selectedSplitMembers, setSelectedSplitMembers] = useState<Set<string>>(() => {
    if (initialValues) {
      const detected = detectSplitMode(initialValues.splits, members.length);
      if (detected === "equal-all") return new Set(members.map((m) => m.memberId));
      return new Set(initialValues.splits.map((s) => s.memberId));
    }
    return new Set(members.map((m) => m.memberId));
  });
  const [customSplitAmounts, setCustomSplitAmounts] = useState<Record<string, string>>(() => {
    if (initialValues && detectSplitMode(initialValues.splits, members.length) === "custom") {
      return Object.fromEntries(
        initialValues.splits.map((s) => [s.memberId, (s.amount / 100).toFixed(2)]),
      );
    }
    return {};
  });

  const amountCentimos = Math.round(Number.parseFloat(amountStr || "0") * 100);
  const isMultiPayer = selectedPayers.size > 1;

  const togglePayer = (memberId: string) => {
    const next = new Set(selectedPayers);
    if (next.has(memberId)) {
      if (next.size > 1) next.delete(memberId);
    } else {
      next.add(memberId);
    }
    setSelectedPayers(next);
  };

  const toggleSplitMember = (memberId: string) => {
    const next = new Set(selectedSplitMembers);
    if (next.has(memberId)) {
      if (next.size > 1) next.delete(memberId);
    } else {
      next.add(memberId);
    }
    setSelectedSplitMembers(next);
  };

  const resetSplitMembers = () => {
    setSelectedSplitMembers(new Set(members.map((m) => m.memberId)));
  };

  const splitPreviewCount =
    splitMode === "equal-all"
      ? members.length
      : splitMode === "equal-select"
        ? selectedSplitMembers.size
        : 0;

  const splitPreview =
    amountCentimos > 0 && splitPreviewCount > 0
      ? `${currencySymbol}${(amountCentimos / 100 / splitPreviewCount).toFixed(2)} each (${splitPreviewCount} members)`
      : null;

  const customSplitTotal =
    splitMode === "custom"
      ? members.reduce((sum, m) => {
          const val = customSplitAmounts[m.memberId];
          return sum + (val ? Math.round(Number.parseFloat(val) * 100) : 0);
        }, 0)
      : 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim() || amountCentimos <= 0) return;

    let payers: { memberId: string; amount: number }[];

    if (isMultiPayer) {
      payers = Array.from(selectedPayers).map((memberId) => ({
        memberId,
        amount: Math.round(Number.parseFloat(payerAmounts[memberId] || "0") * 100),
      }));
      const total = payers.reduce((s, p) => s + p.amount, 0);
      if (total !== amountCentimos) {
        toast.error("Payer amounts must equal the total");
        return;
      }
    } else {
      const payerId = Array.from(selectedPayers)[0]!;
      payers = [{ memberId: payerId, amount: amountCentimos }];
    }

    let splits: { memberId: string; amount: number }[] | undefined;

    if (splitMode === "equal-select") {
      const selected = Array.from(selectedSplitMembers);
      if (selected.length === 0) {
        toast.error("Select at least one member for the split");
        return;
      }
      const count = selected.length;
      const base = Math.floor(amountCentimos / count);
      const rem = amountCentimos - base * count;
      splits = selected.map((uid, i) => ({
        memberId: uid,
        amount: base + (i < rem ? 1 : 0),
      }));
    } else if (splitMode === "custom") {
      splits = members
        .filter((m) => {
          const val = customSplitAmounts[m.memberId];
          return val && Number.parseFloat(val) > 0;
        })
        .map((m) => ({
          memberId: m.memberId,
          amount: Math.round(Number.parseFloat(customSplitAmounts[m.memberId] || "0") * 100),
        }));
      if (splits.length === 0) {
        toast.error("Enter amounts for at least one member");
        return;
      }
      const splitTotal = splits.reduce((s, sp) => s + sp.amount, 0);
      if (splitTotal !== amountCentimos) {
        toast.error(
          `Split total (${(splitTotal / 100).toFixed(2)}) must equal expense amount (${(amountCentimos / 100).toFixed(2)})`,
        );
        return;
      }
    }

    onSubmit({
      description: description.trim(),
      amount: amountCentimos,
      payers,
      splits,
    });
  };

  return (
    <form onSubmit={handleSubmit}>
      <Card className="mb-6">
        <CardContent className="p-6 space-y-6">
          {/* Amount */}
          <div className="space-y-2">
            <Label htmlFor="amount">Amount</Label>
            <div className="flex items-center gap-2">
              <span className="text-lg font-medium text-fg-secondary w-10">{currencySymbol}</span>
              <Input
                id="amount"
                type="number"
                step="0.01"
                min="0.01"
                placeholder="0.00"
                value={amountStr}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setAmountStr(e.target.value)}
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
              rows={3}
              className="resize-y min-h-[4.5rem]"
            />
          </div>

          {/* Receipt placeholder */}
          <div className="space-y-2">
            <Label>Receipt (optional)</Label>
            <div className="border border-dashed border-border rounded-xl p-8 text-center text-fg-muted">
              <p className="text-xs">Image upload coming soon</p>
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
              const isSelected = selectedPayers.has(member.memberId);
              const label =
                member.memberId === currentMemberId
                  ? `You (${member.displayName})`
                  : member.displayName;
              return (
                <div key={member.memberId} className="flex items-center gap-3">
                  <Checkbox
                    checked={isSelected}
                    onCheckedChange={() => togglePayer(member.memberId)}
                  />
                  <span className="flex-1">{label}</span>
                  {isMultiPayer && isSelected && (
                    <div className="flex items-center gap-1 w-32">
                      <span className="text-sm text-fg-secondary">{currencySymbol}</span>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        value={payerAmounts[member.memberId] || ""}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                          setPayerAmounts((prev) => ({
                            ...prev,
                            [member.memberId]: e.target.value,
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

      {/* Split between */}
      <Card className="mb-6">
        <CardContent className="p-6 space-y-4">
          <Label>Split between</Label>

          {/* Mode selector */}
          <div className="flex gap-2">
            <Button
              type="button"
              variant={splitMode === "equal-all" ? "default" : "outline"}
              size="sm"
              onClick={() => setSplitMode("equal-all")}
            >
              Equal (all)
            </Button>
            <Button
              type="button"
              variant={splitMode === "equal-select" ? "default" : "outline"}
              size="sm"
              onClick={() => setSplitMode("equal-select")}
            >
              Equal (select)
            </Button>
            <Button
              type="button"
              variant={splitMode === "custom" ? "default" : "outline"}
              size="sm"
              onClick={() => setSplitMode("custom")}
            >
              Custom amounts
            </Button>
          </div>

          {/* equal-all: static preview */}
          {splitMode === "equal-all" && (
            <div>
              <p className="text-sm text-fg-secondary">Equal split among all active members</p>
              {splitPreview && <p className="text-sm font-medium mt-2">{splitPreview}</p>}
            </div>
          )}

          {/* equal-select: checkboxes + per-member share */}
          {splitMode === "equal-select" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm text-fg-secondary">Select who to split with</p>
                <button
                  type="button"
                  className="text-xs text-accent hover:underline"
                  onClick={resetSplitMembers}
                >
                  Select all
                </button>
              </div>
              {members.map((member) => {
                const isSelected = selectedSplitMembers.has(member.memberId);
                const label =
                  member.memberId === currentMemberId
                    ? `You (${member.displayName})`
                    : member.displayName;
                const perPerson =
                  amountCentimos > 0 && selectedSplitMembers.size > 0
                    ? amountCentimos / 100 / selectedSplitMembers.size
                    : 0;
                return (
                  <div key={member.memberId} className="flex items-center gap-3">
                    <Checkbox
                      checked={isSelected}
                      onCheckedChange={() => toggleSplitMember(member.memberId)}
                    />
                    <span className="flex-1">{label}</span>
                    {isSelected && amountCentimos > 0 && (
                      <span className="text-sm text-fg-secondary">
                        {currencySymbol}
                        {perPerson.toFixed(2)}
                      </span>
                    )}
                  </div>
                );
              })}
              {splitPreview && <p className="text-sm font-medium mt-2">{splitPreview}</p>}
            </div>
          )}

          {/* custom: per-member amount inputs */}
          {splitMode === "custom" && (
            <div className="space-y-3">
              <p className="text-sm text-fg-secondary">Enter amount per member</p>
              {members.map((member) => {
                const label =
                  member.memberId === currentMemberId
                    ? `You (${member.displayName})`
                    : member.displayName;
                return (
                  <div key={member.memberId} className="flex items-center gap-3">
                    <span className="flex-1">{label}</span>
                    <div className="flex items-center gap-1 w-32">
                      <span className="text-sm text-fg-secondary">{currencySymbol}</span>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        value={customSplitAmounts[member.memberId] || ""}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                          setCustomSplitAmounts((prev) => ({
                            ...prev,
                            [member.memberId]: e.target.value,
                          }))
                        }
                        className="h-8 text-sm"
                      />
                    </div>
                  </div>
                );
              })}
              <div className="flex justify-between text-sm pt-2 border-t border-border">
                <span className="text-fg-secondary">Total</span>
                <span
                  className={
                    amountCentimos > 0 && customSplitTotal !== amountCentimos
                      ? "text-negative font-medium"
                      : "font-medium"
                  }
                >
                  {currencySymbol}
                  {(customSplitTotal / 100).toFixed(2)} / {currencySymbol}
                  {(amountCentimos / 100).toFixed(2)}
                </span>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Button
        type="submit"
        className="w-full"
        size="lg"
        disabled={isPending || !description.trim() || amountCentimos <= 0}
      >
        {isPending ? "Saving..." : submitLabel}
      </Button>
    </form>
  );
}
