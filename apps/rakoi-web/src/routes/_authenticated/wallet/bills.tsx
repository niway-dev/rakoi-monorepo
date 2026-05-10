import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { orpc } from "@/lib/api-client";
import { Button, Dialog, DialogContent, DialogTrigger, Input, Label } from "@rakoi/web-ui";
import { toast } from "sonner";
import { captureException } from "@/lib/analytics";

export const Route = createFileRoute("/_authenticated/wallet/bills")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(orpc.wallet.listBills.queryOptions({ input: {} })),
  component: BillsPage,
});

function BillsPage() {
  const queryClient = useQueryClient();
  const { data: response, isPending } = useQuery(orpc.wallet.listBills.queryOptions({ input: {} }));
  const bills = response?.data ?? [];
  const [open, setOpen] = useState(false);

  const toggleBill = useMutation({
    ...orpc.wallet.updateBill.mutationOptions(),
    onSuccess: () => {
      queryClient.invalidateQueries(orpc.wallet.listBills.queryOptions({ input: {} }));
      toast.success("Bill updated");
    },
    onError: (error) => {
      captureException(error, { source: "wallet:toggleBill" });
      toast.error("Failed to update bill");
    },
  });

  const createBill = useMutation({
    ...orpc.wallet.createBill.mutationOptions(),
    onSuccess: () => {
      queryClient.invalidateQueries(orpc.wallet.listBills.queryOptions({ input: {} }));
      toast.success("Bill created");
      setOpen(false);
    },
    onError: (error) => {
      captureException(error, { source: "wallet:createBill" });
      toast.error("Failed to create bill");
    },
  });

  if (isPending) {
    return (
      <div className="p-4 space-y-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-16 bg-surface rounded-lg animate-pulse" />
        ))}
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto px-4 py-6 space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-base font-semibold text-fg">Recurring bills</h1>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger render={<Button size="sm">Add bill</Button>} />
          <DialogContent>
            <CreateBillForm
              onSubmit={(data) => createBill.mutate(data)}
              isPending={createBill.isPending}
            />
          </DialogContent>
        </Dialog>
      </div>

      {bills.length === 0 && (
        <p className="text-sm text-fg-muted text-center py-12">
          No recurring bills yet. Add your first one.
        </p>
      )}

      {bills.map((bill) => (
        <div
          key={bill.id}
          className="flex items-center justify-between bg-surface rounded-lg px-4 py-3"
        >
          <div>
            <p className="text-sm font-medium text-fg">{bill.name}</p>
            <p className="text-xs text-fg-muted">
              Due day {bill.dueDayOfMonth} · {bill.currency} {(bill.amount / 100).toFixed(2)}
            </p>
          </div>
          <Button
            size="sm"
            variant={bill.active ? "outline" : "ghost"}
            onClick={() => toggleBill.mutate({ id: bill.id, active: !bill.active })}
          >
            {bill.active ? "Active" : "Inactive"}
          </Button>
        </div>
      ))}
    </div>
  );
}

type CreateBillFormProps = {
  onSubmit: (data: {
    name: string;
    amount: number;
    currency: string;
    category: string;
    dueDayOfMonth: number;
  }) => void;
  isPending: boolean;
};

function CreateBillForm({ onSubmit, isPending }: CreateBillFormProps) {
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("PEN");
  const [dueDay, setDueDay] = useState("1");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      name,
      amount: Math.round(parseFloat(amount) * 100),
      currency,
      category: "services",
      dueDayOfMonth: parseInt(dueDay, 10),
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 p-4">
      <div className="space-y-1.5">
        <Label htmlFor="name">Bill name</Label>
        <Input
          id="name"
          placeholder="Netflix, Water, Accountant…"
          value={name}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setName(e.target.value)}
          required
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="amount">Amount</Label>
          <Input
            id="amount"
            type="number"
            step="0.01"
            placeholder="0.00"
            value={amount}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setAmount(e.target.value)}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="currency">Currency</Label>
          <Input
            id="currency"
            value={currency}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCurrency(e.target.value)}
          />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="dueDay">Due day of month</Label>
        <Input
          id="dueDay"
          type="number"
          min="1"
          max="31"
          value={dueDay}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setDueDay(e.target.value)}
          required
        />
      </div>
      <Button type="submit" className="w-full" disabled={isPending}>
        {isPending ? "Creating…" : "Create bill"}
      </Button>
    </form>
  );
}
