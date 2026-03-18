import { z } from "zod";
import {
  authErrorSchema,
  notFoundErrorSchema,
  forbiddenErrorSchema,
  successSchema,
} from "../errors";

export const disputePaymentInputSchema = z.object({
  paymentId: z.string().min(1),
  reason: z.string().optional(),
});
export type DisputePaymentInput = z.infer<typeof disputePaymentInputSchema>;

const paymentNotSubmittedErrorSchema = z.object({
  code: z.literal("PAYMENT_NOT_SUBMITTED"),
  message: z.string(),
});

export const disputePaymentOutputSchema = z.discriminatedUnion("code", [
  successSchema(z.object({ disputed: z.literal(true) })),
  authErrorSchema,
  notFoundErrorSchema,
  forbiddenErrorSchema,
  paymentNotSubmittedErrorSchema,
]);
export type DisputePaymentOutput = z.infer<typeof disputePaymentOutputSchema>;
