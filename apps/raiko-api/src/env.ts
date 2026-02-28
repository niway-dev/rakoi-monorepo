import { env as cfEnv } from "cloudflare:workers";
import { raikoApiServerEnvSchema } from "@raiko/infra-env";

export const env = raikoApiServerEnvSchema.parse(cfEnv);
