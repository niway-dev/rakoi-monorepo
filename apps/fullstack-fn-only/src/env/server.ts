import { fullstackServerEnvSchema } from "@raiko/infra-env";

export const env = fullstackServerEnvSchema.parse(process.env);
