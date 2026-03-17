import { z } from "zod";

export const rakoiWebServerEnvSchema = z.object({
  DATABASE_URL: z.string().min(1),
});
