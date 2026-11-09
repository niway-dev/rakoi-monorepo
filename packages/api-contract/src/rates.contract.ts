import { z } from "zod";
import { oc } from "@orpc/contract";

const errorSchema = z.object({ message: z.string(), code: z.string().optional() });

const apiResponseSchema = <T extends z.ZodType>(dataSchema: T) =>
  z.object({ data: dataSchema.nullable(), error: errorSchema.nullable() });

const rateRowSchema = z.object({
  quote: z.string(),
  rate: z.string(), // decimal as string (scale 8)
  rateDate: z.string(), // YYYY-MM-DD
  source: z.string(),
});

const ratesLatestSchema = z.object({
  base: z.string(), // 'USD' pivot
  rates: z.array(rateRowSchema),
  fetchedAt: z.coerce.date().nullable(),
});

/**
 * Rates read API (doc 06). Convenience only: the exact per-currency ledger never
 * depends on it (D1). Cacheable aggressively — rates change ~once/day.
 */
export const ratesContract = {
  latest: oc
    .route({ method: "GET", path: "/rates/latest" })
    .input(z.object({}))
    .output(apiResponseSchema(ratesLatestSchema)),
};
