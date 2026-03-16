import { z } from "zod";

export const rakoiWebServerEnvSchema = z.object({
  DATABASE_URL: z.string().min(1),
  BETTER_AUTH_SECRET: z.string().min(1),
  BETTER_AUTH_URL: z.url(),
  VITE_SERVER_URL: z.url(),
});
