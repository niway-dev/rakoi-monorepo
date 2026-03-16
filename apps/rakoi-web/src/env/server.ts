import { rakoiWebServerEnvSchema } from "@rakoi/infra-env";

export const env = rakoiWebServerEnvSchema.parse(process.env);
