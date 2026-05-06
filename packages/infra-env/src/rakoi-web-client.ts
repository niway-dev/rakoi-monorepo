import { z } from "zod";

export const rakoiWebClientEnvSchema = z.object({
  VITE_PUBLIC_POSTHOG_KEY: z.string().min(1),
  VITE_PUBLIC_POSTHOG_HOST: z.url(),
  VITE_PUBLIC_APP_URL: z.url(),
});
