import { createServiceFetch } from "@rakoi/infra-cloudflare";

// When VITE_SERVER_URL is set (local dev / E2E without a Service Binding), force
// the plain-HTTP path so the proxy fetches the real API origin instead of the
// "http://internal" binding placeholder. Unset in production → use the binding.
const devBackendUrl = (import.meta.env as Record<string, string | undefined>).VITE_SERVER_URL;

export const apiFetch = createServiceFetch(async () => {
  if (devBackendUrl) return null;
  try {
    const { env } = await import("cloudflare:workers");
    return env.API_SERVICE ?? null;
  } catch {
    return null;
  }
});
