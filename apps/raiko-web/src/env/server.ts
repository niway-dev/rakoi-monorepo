import { raikoWebServerEnvSchema } from "@raiko/infra-env";

export const env = raikoWebServerEnvSchema.parse(process.env);
