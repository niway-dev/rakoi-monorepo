import { z } from "zod";
import { commaSeparatedList } from "./utils/transforms";

export const rakoiApiServerEnvSchema = z.object({
  DATABASE_URL: z.string().min(1),
  BETTER_AUTH_SECRET: z.string().min(1),
  BETTER_AUTH_URL: z.url(),
  CORS_ORIGIN: commaSeparatedList,
  RESEND_API_KEY: z.string().min(1),
  RESEND_FROM_EMAIL: z.string().min(1),
  APP_URL: z.url(),
});
