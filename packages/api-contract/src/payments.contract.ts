import { z } from "zod";
import { oc } from "@orpc/contract";
import { MAX_MINOR_AMOUNT, SUPPORTED_CURRENCIES } from "@rakoi/domain/money";

const apiResponseSchema = <T extends z.ZodType>(dataSchema: T) =>
  z.object({ data: dataSchema.nullable(), error: z.object({ message: z.string() }).nullable() });

export const paymentsContract = {
  confirmPayment: oc
    .route({ method: "POST", path: "/payments/{paymentId}/confirm" })
    .input(z.object({ paymentId: z.string().min(1) }))
    .output(apiResponseSchema(z.object({ confirmed: z.boolean() }))),

  disputePayment: oc
    .route({ method: "POST", path: "/payments/{paymentId}/dispute" })
    .input(z.object({ paymentId: z.string().min(1), reason: z.string().optional() }))
    .output(apiResponseSchema(z.object({ disputed: z.boolean() }))),

  sendReminder: oc
    .route({ method: "POST", path: "/payments/remind" })
    .input(
      z.object({
        groupId: z.string().min(1),
        debtorMemberId: z.string().min(1),
        amount: z.number().int().positive().max(MAX_MINOR_AMOUNT),
        currency: z.enum(SUPPORTED_CURRENCIES).optional(),
      }),
    )
    .output(apiResponseSchema(z.object({ success: z.boolean() }))),
};
