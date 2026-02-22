import { fullstackClientEnvSchema } from "@raiko/infra-env";

export const clientEnv = fullstackClientEnvSchema.parse({
  VITE_PUBLIC_POSTHOG_KEY: import.meta.env.VITE_PUBLIC_POSTHOG_KEY,
  VITE_PUBLIC_POSTHOG_HOST: import.meta.env.VITE_PUBLIC_POSTHOG_HOST,
});
