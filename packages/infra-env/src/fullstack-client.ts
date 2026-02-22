import { z } from "zod";

export const fullstackClientEnvSchema = z.object({
  VITE_PUBLIC_POSTHOG_KEY: z.string().min(1),
  VITE_PUBLIC_POSTHOG_HOST: z.string().url(),
});
