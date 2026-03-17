import { z } from "zod";
import { commaSeparatedList } from "./utils/transforms";

export const rakoiApiServerEnvSchema = z.object({
  DATABASE_URL: z.string().min(1),
  BETTER_AUTH_SECRET: z.string().min(1),
  BETTER_AUTH_URL: z.url(),
  CORS_ORIGIN: commaSeparatedList,
});
