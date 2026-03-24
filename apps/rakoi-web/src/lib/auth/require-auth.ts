import { getAuthSession } from "@/lib/auth/get-auth-session";
import { Errors } from "@/lib/server/errors";

export async function requireAuth() {
  const session = await getAuthSession();
  if (!session) throw Errors.unauthorized();
  return session;
}
