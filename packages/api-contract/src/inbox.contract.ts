import { z } from "zod";
import { oc } from "@orpc/contract";

const apiResponseSchema = <T extends z.ZodType>(dataSchema: T) =>
  z.object({ data: dataSchema.nullable(), error: z.object({ message: z.string() }).nullable() });

export const inboxContract = {
  /** How many things are waiting on the signed-in person, for the Inbox's badge. */
  getPendingCount: oc
    .route({ method: "GET", path: "/inbox/pending-count" })
    .input(
      z.object({
        // The person's own day, "YYYY-MM-DD": the server does not know their time zone.
        today: z.iso.date(),
      }),
    )
    .output(apiResponseSchema(z.object({ count: z.number().int().nonnegative() }))),
};
