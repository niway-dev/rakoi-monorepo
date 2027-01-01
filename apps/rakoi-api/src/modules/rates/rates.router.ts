import { implement, ORPCError } from "@orpc/server";
import { ratesContract } from "@rakoi/api-contract";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { ExchangeRateRepository } from "@rakoi/infra-db/repositories";
import { authMiddleware } from "../../middleware/auth";
import { logError } from "../../utils/log";
import { env } from "../../env";

const db = createDatabaseClient(env.DATABASE_URL);
const exchangeRateRepo = new ExchangeRateRepository(db);

const impl = implement(ratesContract).$context<{ headers: Headers }>();

/**
 * Rates read API (doc 06). Serves the settlement prefill + client-side
 * consolidated. Convenience only — the ledger never depends on it (D1).
 */
export const ratesRouter = impl.router({
  latest: impl.latest.use(authMiddleware).handler(async () => {
    try {
      const rows = await exchangeRateRepo.getLatestAll("USD");
      const rates = rows.map((r) => ({
        quote: r.quoteCurrency,
        rate: r.rate,
        rateDate: r.rateDate,
        source: r.source,
      }));
      // Most recent fetch across the set (null if empty).
      const fetchedAt = rows.reduce<Date | null>(
        (acc, r) => (acc === null || r.fetchedAt > acc ? r.fetchedAt : acc),
        null,
      );
      return { data: { base: "USD", rates, fetchedAt }, error: null };
    } catch (e) {
      logError("api:rates.latest", String(e), {});
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to load rates" });
    }
  }),
});
