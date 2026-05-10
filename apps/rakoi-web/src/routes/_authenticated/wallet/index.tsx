import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useWalletDashboard } from "@/hooks/use-wallet-dashboard";
import { orpc } from "@/lib/api-client";
import { Button, Dialog, DialogContent, DialogTrigger, Input, Label } from "@rakoi/web-ui";
import { toast } from "sonner";
import { captureException } from "@/lib/analytics";
import { CURRENCY_INFO } from "@rakoi/domain/constants";

export const Route = createFileRoute("/_authenticated/wallet/")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(orpc.wallet.getDashboard.queryOptions({ input: {} })),
  component: WalletPage,
});

const CATEGORIES = [
  { value: "salary", label: "Salary" },
  { value: "freelance", label: "Freelance" },
  { value: "income_other", label: "Other income" },
  { value: "food", label: "Food" },
  { value: "transport", label: "Transport" },
  { value: "entertainment", label: "Entertainment" },
  { value: "health", label: "Health" },
  { value: "housing", label: "Housing" },
  { value: "utilities", label: "Utilities" },
  { value: "services", label: "Services" },
  { value: "expense_other", label: "Other expense" },
];

function WalletPage() {
  const queryClient = useQueryClient();
  const { data: response, isPending } = useWalletDashboard();
  const dashboard = response?.data;
  const [open, setOpen] = useState(false);

  const createEntry = useMutation({
    ...orpc.wallet.createEntry.mutationOptions(),
    onSuccess: () => {
      queryClient.invalidateQueries(orpc.wallet.getDashboard.queryOptions({ input: {} }));
      toast.success("Entry added");
      setOpen(false);
    },
    onError: (error) => {
      captureException(error, { source: "wallet:createEntry" });
      toast.error("Failed to add entry");
    },
  });

  if (isPending) {
    return (
      <div className="p-4 space-y-3">
        <div className="h-24 bg-surface rounded-xl animate-pulse" />
        <div className="h-40 bg-surface rounded-xl animate-pulse" />
      </div>
    );
  }

  if (!dashboard) {
    return <div className="p-4 text-negative text-sm">Failed to load wallet.</div>;
  }

  return (
    <div className="max-w-lg mx-auto px-4 py-6 space-y-6">
      {/* Monthly summary */}
      <div className="bg-surface rounded-xl p-4 space-y-3">
        <p className="text-xs font-medium text-fg-muted uppercase tracking-wide">
          {new Date(dashboard.month + "-01").toLocaleString("en-US", {
            month: "long",
            year: "numeric",
          })}
        </p>
        <div className="flex justify-between">
          <div>
            <p className="text-xs text-fg-secondary">In</p>
            <p className="font-display text-lg font-semibold text-positive">
              +{(dashboard.totalIn / 100).toFixed(2)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-fg-secondary">Out</p>
            <p className="font-display text-lg font-semibold text-negative">
              -{(dashboard.totalOut / 100).toFixed(2)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-fg-secondary">Net</p>
            <p
              className={`font-display text-lg font-semibold ${
                dashboard.netBalance >= 0 ? "text-positive" : "text-negative"
              }`}
            >
              {dashboard.netBalance >= 0 ? "+" : "-"}
              {Math.abs(dashboard.netBalance / 100).toFixed(2)}
            </p>
          </div>
        </div>
      </div>

      {/* Pending bills */}
      {dashboard.pendingBills.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-sm font-semibold text-fg">Pending bills</h2>
          {dashboard.pendingBills.map((bill) => (
            <div
              key={bill.id}
              className="flex items-center justify-between bg-surface rounded-lg px-4 py-3 border border-warning-border"
            >
              <div>
                <p className="text-sm font-medium text-fg">{bill.recurringBillId}</p>
                <p className="text-xs text-fg-muted">
                  Due {new Date(bill.dueDate).toLocaleDateString()}
                </p>
              </div>
              <span className="text-xs px-2 py-0.5 rounded-sm bg-warning-muted text-warning font-medium">
                Pending
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Entry list */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-fg">Recent entries</h2>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger render={<Button size="sm">Add entry</Button>} />
            <DialogContent>
              <AddEntryForm
                onSubmit={(data) => createEntry.mutate(data)}
                isPending={createEntry.isPending}
              />
            </DialogContent>
          </Dialog>
        </div>

        {dashboard.recentEntries.length === 0 && (
          <p className="text-sm text-fg-muted text-center py-8">
            No entries this month. Add your first income or expense.
          </p>
        )}

        {dashboard.recentEntries.map((entry) => (
          <div
            key={entry.id}
            className="flex items-center justify-between bg-surface rounded-lg px-4 py-3"
          >
            <div className="min-w-0">
              <p className="text-sm font-medium text-fg truncate">{entry.description}</p>
              <div className="flex items-center gap-2 mt-0.5">
                <p className="text-xs text-fg-muted">{new Date(entry.date).toLocaleDateString()}</p>
                {entry.source === "group_expense" && entry.syncStatus === "out_of_sync" && (
                  <span className="text-xs px-1.5 py-0.5 rounded-sm bg-warning-muted text-warning">
                    Split updated — sync?
                  </span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {entry.status === "pending" && (
                <span className="text-xs px-2 py-0.5 rounded-sm bg-warning-muted text-warning">
                  Pending
                </span>
              )}
              <p
                className={`font-display text-sm font-semibold tabular-nums ${
                  entry.type === "income" ? "text-positive" : "text-negative"
                }`}
              >
                {entry.type === "income" ? "+" : "-"}
                {(entry.amount / 100).toFixed(2)}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

type AddEntryFormProps = {
  onSubmit: (data: {
    type: "income" | "expense";
    amount: number;
    currency: string;
    category: string;
    description: string;
    date: Date;
    note?: string;
  }) => void;
  isPending: boolean;
};

function AddEntryForm({ onSubmit, isPending }: AddEntryFormProps) {
  const [type, setType] = useState<"income" | "expense">("expense");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("PEN");
  const [category, setCategory] = useState("expense_other");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [note, setNote] = useState("");

  const incomeCategories = CATEGORIES.filter((c) =>
    ["salary", "freelance", "income_other"].includes(c.value),
  );
  const expenseCategories = CATEGORIES.filter(
    (c) => !["salary", "freelance", "income_other"].includes(c.value),
  );
  const visibleCategories = type === "income" ? incomeCategories : expenseCategories;

  const handleTypeChange = (next: "income" | "expense") => {
    setType(next);
    setCategory(next === "income" ? "income_other" : "expense_other");
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      type,
      amount: Math.round(parseFloat(amount) * 100),
      currency,
      category,
      description,
      date: new Date(date),
      note: note || undefined,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 p-4">
      <p className="text-sm font-semibold text-fg">Add entry</p>

      {/* Type toggle */}
      <div className="flex gap-2">
        <Button
          type="button"
          variant={type === "expense" ? "default" : "outline"}
          size="sm"
          className="flex-1"
          onClick={() => handleTypeChange("expense")}
        >
          Expense
        </Button>
        <Button
          type="button"
          variant={type === "income" ? "default" : "outline"}
          size="sm"
          className="flex-1"
          onClick={() => handleTypeChange("income")}
        >
          Income
        </Button>
      </div>

      {/* Description */}
      <div className="space-y-1.5">
        <Label htmlFor="description">Description</Label>
        <Input
          id="description"
          placeholder="Lunch, Salary, Netflix…"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          required
        />
      </div>

      {/* Amount + Currency */}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="amount">Amount</Label>
          <Input
            id="amount"
            type="number"
            step="0.01"
            min="0.01"
            placeholder="0.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="currency">Currency</Label>
          <select
            id="currency"
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            className="w-full rounded-md border border-border bg-bg px-3 py-2 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-accent"
          >
            {(Object.entries(CURRENCY_INFO) as [string, { name: string; symbol: string }][]).map(
              ([code, info]) => (
                <option key={code} value={code}>
                  {info.symbol} {code}
                </option>
              ),
            )}
          </select>
        </div>
      </div>

      {/* Category */}
      <div className="space-y-1.5">
        <Label htmlFor="category">Category</Label>
        <select
          id="category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="w-full rounded-md border border-border bg-bg px-3 py-2 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-accent"
        >
          {visibleCategories.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </div>

      {/* Date */}
      <div className="space-y-1.5">
        <Label htmlFor="date">Date</Label>
        <Input
          id="date"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          required
        />
      </div>

      {/* Note (optional) */}
      <div className="space-y-1.5">
        <Label htmlFor="note">Note (optional)</Label>
        <Input
          id="note"
          placeholder="Any extra detail…"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>

      <Button type="submit" className="w-full" disabled={isPending}>
        {isPending ? "Adding…" : "Add entry"}
      </Button>
    </form>
  );
}
