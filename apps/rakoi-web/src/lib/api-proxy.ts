import { createProxyHandler } from "@rakoi/infra-cloudflare";
import { apiFetch } from "./api-fetch";

// In local dev / E2E this is the API origin (e.g. http://localhost:3101) and the
// proxy fetches it over plain HTTP. In production it is undefined, so the proxy
// keeps the "http://internal" placeholder and routes via the Service Binding.
const backendUrl = (import.meta.env as Record<string, string | undefined>).VITE_SERVER_URL;

export const authProxyHandler = createProxyHandler({
  backendUrl,
  fetchFn: (req) => apiFetch(req),
  forwardedHeaders: true,
  logPrefix: "auth-proxy",
});

export const apiProxyHandler = createProxyHandler({
  backendUrl,
  fetchFn: (req) => apiFetch(req),
  forwardedHeaders: true,
  logPrefix: "api-proxy",
});
