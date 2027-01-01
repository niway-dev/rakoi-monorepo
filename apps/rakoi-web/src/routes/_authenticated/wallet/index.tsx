import { createFileRoute, useNavigate, useRouterState } from "@tanstack/react-router";
import { parseMonth } from "@/components/v2/wallet/month-model";
import { MonthScreen } from "@/components/v2/wallet/month-screen";
import { monthNow } from "@/components/v2/wallet/use-days";
import { walletMonthOptions } from "@/hooks/use-wallet-dashboard";

export const Route = createFileRoute("/_authenticated/wallet/")({
  validateSearch: (search: Record<string, unknown>): { month?: string } => ({
    month: parseMonth(search.month),
  }),
  loaderDeps: ({ search }) => ({ month: search.month }),
  // Only the server waits for the month, to render it. In the browser the screen
  // fetches it, so the new month shows at once and is asked for once. A failure
  // is left to the page, which offers to try again.
  loader: ({ context, deps }) =>
    typeof document === "undefined"
      ? context.queryClient.prefetchQuery(walletMonthOptions(deps.month ?? monthNow()))
      : undefined,
  component: WalletMonthPage,
});

function WalletMonthPage() {
  const navigate = useNavigate();
  // The address being gone to, not the one last loaded: every navigation waits
  // for the session first, and the header must not. Once the address has left
  // the wallet, the screen keeps the month it had.
  const month = useRouterState({
    select: (state) => {
      const onWallet = state.location.pathname.replace(/\/$/, "") === "/wallet";
      const search = onWallet ? state.location.search : state.resolvedLocation?.search;
      return parseMonth((search as { month?: unknown } | undefined)?.month);
    },
  });

  return (
    <MonthScreen
      month={month}
      onMonthChange={(next) =>
        void navigate({
          to: ".",
          search: ((previous: Record<string, unknown>) => ({ ...previous, month: next })) as never,
          replace: true,
          resetScroll: false,
        })
      }
    />
  );
}
