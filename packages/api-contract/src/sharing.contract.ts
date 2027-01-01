import { z } from "zod";
import { oc } from "@orpc/contract";

const apiResponseSchema = <T extends z.ZodType>(dataSchema: T) =>
  z.object({ data: dataSchema.nullable(), error: z.object({ message: z.string() }).nullable() });

const shareSummarySchema = z.object({
  slug: z.string(),
  snapshot: z.string(),
  viewCount: z.number(),
  createdAt: z.coerce.date(),
});

const currencyAmountSchema = z.object({
  currency: z.string(),
  amountMinor: z.number(),
});

/**
 * Snapshot stored as JSON on the share link. Older snapshots lack the
 * per-currency fields, so every one of them is optional.
 */
export const shareSnapshotSchema = z.object({
  group_name: z.string(),
  currency: z.string(),
  total_expenses: z.number(),
  total_expenses_by_currency: z.array(currencyAmountSchema).optional(),
  members: z.array(
    z.object({
      member_id: z.string(),
      display_name: z.string(),
      is_offline: z.boolean(),
      total_paid: z.number(),
      total_owed: z.number(),
      balance: z.number(),
    }),
  ),
  settlements: z.array(
    z.object({
      from_member_id: z.string(),
      from_name: z.string(),
      to_member_id: z.string(),
      to_name: z.string(),
      amount: z.number(),
    }),
  ),
  balances_by_currency: z
    .array(
      z.object({
        member_id: z.string(),
        currency: z.string(),
        amountMinor: z.number(),
      }),
    )
    .optional(),
  simplified_debts_by_currency: z
    .array(
      z.object({
        from_member_id: z.string(),
        from_name: z.string(),
        to_member_id: z.string(),
        to_name: z.string(),
        currency: z.string(),
        amountMinor: z.number(),
      }),
    )
    .optional(),
  generated_at: z.string(),
});

export type ShareSnapshot = z.infer<typeof shareSnapshotSchema>;

export const sharingContract = {
  generateShareSummary: oc
    .route({ method: "POST", path: "/sharing/{groupId}/generate", successStatus: 201 })
    .input(z.object({ groupId: z.string().min(1) }))
    .output(apiResponseSchema(z.object({ slug: z.string() }))),

  getShareSummary: oc
    .route({ method: "GET", path: "/sharing/{slug}" })
    .input(z.object({ slug: z.string().min(1) }))
    .output(apiResponseSchema(shareSummarySchema)),

  getGroupShareLink: oc
    .route({ method: "GET", path: "/groups/{groupId}/share-link" })
    .input(z.object({ groupId: z.string().min(1) }))
    .output(apiResponseSchema(z.object({ slug: z.string().nullable() }))),
};
