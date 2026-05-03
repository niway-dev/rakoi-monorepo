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
