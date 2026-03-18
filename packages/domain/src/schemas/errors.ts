import { z } from "zod";

export const authErrorSchema = z.object({
  code: z.literal("AUTH_ERROR"),
  message: z.string(),
});
export type AuthError = z.infer<typeof authErrorSchema>;

export const notFoundErrorSchema = z.object({
  code: z.literal("NOT_FOUND"),
  message: z.string(),
});
export type NotFoundError = z.infer<typeof notFoundErrorSchema>;

export const forbiddenErrorSchema = z.object({
  code: z.literal("FORBIDDEN"),
  message: z.string(),
});
export type ForbiddenError = z.infer<typeof forbiddenErrorSchema>;

export const validationErrorSchema = z.object({
  code: z.literal("VALIDATION_ERROR"),
  message: z.string(),
});
export type ValidationError = z.infer<typeof validationErrorSchema>;

export const successSchema = <T extends z.ZodType>(dataSchema: T) =>
  z.object({ code: z.literal("SUCCESS"), data: dataSchema });
