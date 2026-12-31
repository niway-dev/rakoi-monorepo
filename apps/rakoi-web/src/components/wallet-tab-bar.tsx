import { Link } from "@tanstack/react-router";
import { LayoutDashboard, Receipt } from "lucide-react";

const TAB_BASE = "flex-1 flex flex-col items-center justify-center gap-0.5 py-2.5 text-xs";

export function WalletTabBar() {
  return (
    <div className="fixed bottom-0 left-[var(--app-sidebar-width,0px)] right-0 z-30 bg-bg border-t border-border flex">
      <Link
        to="/wallet"
        activeOptions={{ exact: true }}
        className={TAB_BASE}
        activeProps={{ className: "text-accent font-semibold" }}
        inactiveProps={{ className: "text-fg-muted" }}
      >
        <LayoutDashboard size={20} />
        Dashboard
      </Link>
      <Link
        to="/wallet/bills"
        className={TAB_BASE}
        activeProps={{ className: "text-accent font-semibold" }}
        inactiveProps={{ className: "text-fg-muted" }}
      >
        <Receipt size={20} />
        Bills
      </Link>
    </div>
  );
}
