import { createFileRoute } from "@tanstack/react-router";
import { useWalletDashboard } from "@/hooks/use-wallet-dashboard";
import { orpc } from "@/lib/api-client";

export const Route = createFileRoute("/_authenticated/wallet/")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(orpc.wallet.getDashboard.queryOptions({ input: {} })),
  component: WalletPage,
});

function WalletPage() {
  const { data: response, isPending } = useWalletDashboard();
  const dashboard = response?.data;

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
        <h2 className="text-sm font-semibold text-fg">Recent entries</h2>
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
