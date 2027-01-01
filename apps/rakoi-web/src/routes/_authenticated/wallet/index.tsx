import { createFileRoute, useNavigate, useRouterState } from "@tanstack/react-router";
import { parseMonth } from "@/components/v2/wallet/month-model";
import { MonthScreen } from "@/components/v2/wallet/month-screen";
import { RecurringScreen } from "@/components/v2/wallet/recurring-screen";
import { monthNow } from "@/components/v2/wallet/use-days";
import {
  groupRecurringOptions,
  walletBillsOptions,
  walletMonthOptions,
} from "@/hooks/use-wallet-dashboard";

type WalletSearch = { month?: string; tab?: "recurring" };

const parseTab = (value: unknown) => (value === "recurring" ? value : undefined);

export const Route = createFileRoute("/_authenticated/wallet/")({
  validateSearch: (search: Record<string, unknown>): WalletSearch => ({
    month: parseMonth(search.month),
    tab: parseTab(search.tab),
  }),
  loaderDeps: ({ search }) => ({ month: search.month, tab: search.tab }),
  // Only the server waits for the data, to render it. In the browser the screen
  // fetches it, so a new month or tab shows at once and is asked for once. A
  // failure is left to the page, which offers to try again. An earlier month is
  // left to the browser too: only it knows which month the person is in, and
  // asking without saying it can put a new bill in a month before it existed.
  loader: ({ context, deps }) => {
    if (typeof document !== "undefined") return undefined;
    const prefetch = context.queryClient;
    if (deps.tab !== "recurring") {
      const month = deps.month ?? monthNow();
      if (month < monthNow()) return undefined;
      return prefetch.prefetchQuery(walletMonthOptions(month));
    }
    return Promise.all([
      prefetch.prefetchQuery(walletBillsOptions()),
      prefetch.prefetchQuery(groupRecurringOptions()),
      prefetch.prefetchQuery(walletMonthOptions(monthNow())),
    ]);
  },
  component: WalletPage,
});

/**
 * A search value of the address being gone to, not the one last loaded: every
 * navigation waits for the session first, and the header must not. Once the
 * address has left the wallet, the screen keeps what it had.
 */
function useWalletSearch<Key extends keyof WalletSearch>(key: Key): unknown {
  return useRouterState({
    select: (state) => {
      const onWallet = state.location.pathname.replace(/\/$/, "") === "/wallet";
      const search = onWallet ? state.location.search : state.resolvedLocation?.search;
      return (search as Record<string, unknown> | undefined)?.[key];
    },
  });
}

function WalletPage() {
  const navigate = useNavigate();
  const month = parseMonth(useWalletSearch("month"));
  const tab = parseTab(useWalletSearch("tab"));

  if (tab === "recurring") return <RecurringScreen />;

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
