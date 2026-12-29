/* eslint-disable import/no-unresolved */
import { createAuthClient } from "better-auth/react";
import { expoClient } from "@better-auth/expo/client";
/* eslint-enable import/no-unresolved */
import * as SecureStore from "expo-secure-store";
import { env } from "./env";

// Must match `scheme` in app.json and the API's trusted origins.
const APP_SCHEME = "mobile";

export const authClient = createAuthClient({
  baseURL: env.EXPO_PUBLIC_API_URL,
  disableDefaultFetchPlugins: true,
  // Without `origin`, the API's Expo plugin copies `expo-origin` onto the request,
  // which throws on Cloudflare Workers (immutable headers) and returns a 500.
  fetchOptions: { headers: { origin: `${APP_SCHEME}://` } },
  plugins: [
    expoClient({
      scheme: APP_SCHEME,
      storagePrefix: APP_SCHEME,
      storage: SecureStore,
    }),
  ],
});

export const { signIn, signUp, signOut, useSession } = authClient;
