import { Link } from "@tanstack/react-router";
import { LayoutDashboard, Receipt } from "lucide-react";

export function WalletTabBar() {
  const activeClass = "text-accent font-semibold";
  const inactiveClass = "text-fg-muted";

  return (
    <div className="fixed bottom-0 left-0 right-0 z-30 bg-bg border-t border-border flex">
      <Link
        to="/wallet"
        activeOptions={{ exact: true }}
        activeProps={{
          className: `flex-1 flex flex-col items-center justify-center gap-0.5 py-2.5 text-xs ${activeClass}`,
        }}
        className={`flex-1 flex flex-col items-center justify-center gap-0.5 py-2.5 text-xs ${inactiveClass}`}
      >
        <LayoutDashboard size={20} />
        Dashboard
      </Link>
      <Link
        to="/wallet/bills"
        activeProps={{
          className: `flex-1 flex flex-col items-center justify-center gap-0.5 py-2.5 text-xs ${activeClass}`,
        }}
        className={`flex-1 flex flex-col items-center justify-center gap-0.5 py-2.5 text-xs ${inactiveClass}`}
      >
        <Receipt size={20} />
        Bills
      </Link>
    </div>
  );
}
