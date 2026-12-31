import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { today } from "@/components/v2/add/days";
import { parseMonth } from "@/components/v2/wallet/month-model";
import { MonthScreen } from "@/components/v2/wallet/month-screen";
import { orpc } from "@/lib/api-client";

export const Route = createFileRoute("/_authenticated/wallet/")({
  validateSearch: (search: Record<string, unknown>): { month?: string } => ({
    month: parseMonth(search.month),
  }),
  loaderDeps: ({ search }) => ({ month: search.month }),
  // A failure is left to the page, which offers to try again.
  loader: ({ context, deps }) =>
    context.queryClient.prefetchQuery({
      ...orpc.wallet.getDashboard.queryOptions({
        input: { month: deps.month ?? today().slice(0, 7) },
      }),
      meta: { reportsOwnErrors: true },
    }),
  component: WalletMonthPage,
});

function WalletMonthPage() {
  const navigate = useNavigate();
  const month = useSearch({
    strict: false,
    select: (search) => parseMonth((search as { month?: unknown }).month),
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
