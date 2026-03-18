import { z } from "zod";
import {
  authErrorSchema,
  notFoundErrorSchema,
  forbiddenErrorSchema,
  successSchema,
} from "../errors";

export const confirmPaymentInputSchema = z.object({
  paymentId: z.string().min(1),
});
export type ConfirmPaymentInput = z.infer<typeof confirmPaymentInputSchema>;

const paymentNotSubmittedErrorSchema = z.object({
  code: z.literal("PAYMENT_NOT_SUBMITTED"),
  message: z.string(),
});

const settlementOverpaidErrorSchema = z.object({
  code: z.literal("SETTLEMENT_OVERPAID"),
  message: z.string(),
});

export const confirmPaymentOutputSchema = z.discriminatedUnion("code", [
  successSchema(z.object({ confirmed: z.literal(true) })),
  authErrorSchema,
  notFoundErrorSchema,
  forbiddenErrorSchema,
  paymentNotSubmittedErrorSchema,
  settlementOverpaidErrorSchema,
]);
export type ConfirmPaymentOutput = z.infer<typeof confirmPaymentOutputSchema>;
