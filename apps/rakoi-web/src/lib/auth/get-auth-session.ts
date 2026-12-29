import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders, getRequestUrl } from "@tanstack/react-start/server";
import { apiFetch } from "@/lib/api-fetch";
import { sessionLookupHeaders } from "./session-headers";
import type { AuthSession } from "./types";

export const getAuthSession = createServerFn({ method: "GET" }).handler(
  async (): Promise<AuthSession | null> => {
    const headers = sessionLookupHeaders(getRequestHeaders());

    if (!headers) return null;

    try {
      const { origin } = getRequestUrl();
      const response = await apiFetch(`${origin}/api/auth/get-session`, { headers });

      if (!response.ok) return null;

      const data = await response.json();
      return data as AuthSession;
    } catch (error) {
      console.error("[auth] Failed to get session:", error);
      return null;
    }
  },
);
