import { z } from "zod";

export const raikoWebServerEnvSchema = z.object({
  DATABASE_URL: z.string().min(1),
  BETTER_AUTH_SECRET: z.string().min(1),
  BETTER_AUTH_URL: z.string().url(),
  VITE_SERVER_URL: z.string().url(),
});
