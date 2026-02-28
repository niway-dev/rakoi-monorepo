import { z } from "zod";
import { commaSeparatedList } from "./transforms";

export const raikoApiServerEnvSchema = z.object({
  DATABASE_URL: z.string().min(1),
  BETTER_AUTH_SECRET: z.string().min(1),
  BETTER_AUTH_URL: z.string().url(),
  CORS_ORIGIN: commaSeparatedList,
});
