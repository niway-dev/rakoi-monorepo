import { env as cfEnv } from "cloudflare:workers";
import { rakoiApiServerEnvSchema } from "@rakoi/infra-env";

export const env = rakoiApiServerEnvSchema.parse(cfEnv);

// TEMP diagnostic: compare the cloudflare:workers DATABASE_URL (used by the
// oRPC layer) with process.env.DATABASE_URL (used by Better Auth, which works).
// eslint-disable-next-line no-console
console.error(
  "[diag-env]",
  JSON.stringify({
    cfLen: env.DATABASE_URL?.length ?? null,
    procLen: process.env.DATABASE_URL?.length ?? null,
    equal: env.DATABASE_URL === process.env.DATABASE_URL,
    cfHost: env.DATABASE_URL?.match(/@([^/?]+)/)?.[1] ?? null,
    procHost: process.env.DATABASE_URL?.match(/@([^/?]+)/)?.[1] ?? null,
    cfHasQuotes: /^['"]/.test(env.DATABASE_URL ?? ""),
  }),
);
