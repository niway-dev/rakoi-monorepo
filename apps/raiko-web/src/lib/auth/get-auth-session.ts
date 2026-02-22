import { auth } from "./auth-server";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import type { AuthSession } from "./types";

export const getAuthSession = createServerFn({ method: "GET" }).handler(
  async (): Promise<AuthSession | null> => {
    try {
      const headers = getRequestHeaders();
      const session = await auth.api.getSession({ headers });
      if (!session) {
        return null;
      }
      return {
        session: session.session,
        user: session.user,
      };
    } catch {
      return null;
    }
  },
);
