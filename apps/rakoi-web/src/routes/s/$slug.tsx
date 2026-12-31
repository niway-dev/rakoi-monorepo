import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { CURRENCY_INFO } from "@rakoi/domain/constants";
import type { Currency } from "@rakoi/domain/constants";
import { api } from "@/lib/api-client";
import { ShareSummaryLoading, ShareSummaryView } from "@/components/share-page/share-summary-view";
import type { ShareSummaryData } from "@/components/share-page/share-summary-view";

const shareSummaryQueryOptions = (slug: string) =>
  queryOptions({
    queryKey: ["share-summary", slug],
    queryFn: async () => {
      const res = await api.sharing.getShareSummary({ slug });
      if (!res.data) return res;
      // Parse snapshot and reconstruct ShareSummaryData
      let parsed: Omit<ShareSummaryData, "view_count">;
      try {
        parsed = JSON.parse(res.data.snapshot);
      } catch {
        return { data: null, error: { message: "Invalid summary data" } };
      }
      return {
        data: {
          ...parsed,
          view_count: res.data.viewCount,
        } as ShareSummaryData,
        error: null,
      };
    },
  });

export const Route = createFileRoute("/s/$slug")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(shareSummaryQueryOptions(params.slug)),
  head: ({ loaderData }) => {
    const data = (loaderData as { data?: ShareSummaryData } | undefined)?.data;
    if (!data) {
      return { meta: [{ title: "Rakoi — Summary not found" }] };
    }
    const info = CURRENCY_INFO[data.currency as Currency];
    const total = info
      ? `${info.symbol}${(data.total_expenses / 100).toFixed(info.decimalPlaces)}`
      : `${data.total_expenses}`;
    const description = `${data.members.length} members · Total: ${total} · ${data.settlements.length} settlement${data.settlements.length !== 1 ? "s" : ""} pending`;

    return {
      meta: [
        { title: `${data.group_name} — Rakoi` },
        { name: "description", content: description },
        { property: "og:title", content: `${data.group_name} — Expense Summary` },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { property: "og:image", content: "/logo.svg" },
        { property: "og:site_name", content: "Rakoi" },
      ],
    };
  },
  component: ShareSummaryPage,
  pendingComponent: ShareSummaryLoading,
  pendingMs: 0,
});

function ShareSummaryPage() {
  const { slug } = Route.useParams();
  const { isAuthenticated } = Route.useRouteContext();
  const { data: response, isPending } = useQuery(shareSummaryQueryOptions(slug));

  if (isPending) return <ShareSummaryLoading />;

  return (
    <ShareSummaryView
      data={(response?.data as ShareSummaryData | undefined) ?? null}
      isAuthenticated={isAuthenticated}
      redirectPath={`/s/${slug}`}
    />
  );
}
