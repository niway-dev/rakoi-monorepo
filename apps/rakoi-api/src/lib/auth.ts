import { baseConfig, getCustomSession } from "@rakoi/infra-auth";
import { betterAuth } from "better-auth";
import { customSession } from "better-auth/plugins";
import { expo } from "@better-auth/expo";

export const auth = betterAuth({
  ...baseConfig,
  // import { env } from "../env";
  // trustedOrigins: [...env.CORS_ORIGIN, "exp://", "mobile://", "exp://*"],
  trustedOrigins: ["exp://", "mobile://", "exp://*"],
  plugins: [...(baseConfig.plugins ?? []), customSession(getCustomSession, baseConfig), expo()],
});
