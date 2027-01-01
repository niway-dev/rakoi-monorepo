import { useQuery } from "@tanstack/react-query";

import { unwrap } from "@/features/expenses/envelope";
import type { ApiEnvelope } from "@/features/expenses/types";
import { apiFetch } from "@/lib/api-client";

import type { RatesSnapshot } from "@rakoi/domain/rates";

export const ratesKeys = {
  latest: ["rates", "latest"] as const,
};

/** Latest USD→X rates; a failed or empty answer leaves totals in their own currencies. */
export function useRatesLatest() {
  return useQuery({
    queryKey: ratesKeys.latest,
    queryFn: async () => unwrap(await apiFetch<ApiEnvelope<RatesSnapshot>>("/api/v1/rates/latest")),
  });
}
