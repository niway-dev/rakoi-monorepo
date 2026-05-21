// Vitest alias for `cloudflare:workers` so the API can be imported in Node.
//
// In production this module is provided by the workerd runtime; locally we
// expose `process.env` as the bindings object so `rakoiApiServerEnvSchema.parse(env)`
// works against whatever was loaded into the process (e.g. via `dotenvx -f .env.test`).
export const env = process.env as Record<string, string | undefined>;
