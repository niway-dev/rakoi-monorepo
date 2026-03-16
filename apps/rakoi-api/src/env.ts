import { env as cfEnv } from "cloudflare:workers";
import { rakoiApiServerEnvSchema } from "@rakoi/infra-env";

export const env = rakoiApiServerEnvSchema.parse(cfEnv);
