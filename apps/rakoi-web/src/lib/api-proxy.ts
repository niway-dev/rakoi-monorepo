import { createProxyHandler } from "@rakoi/infra-cloudflare";
import { apiFetch } from "./api-fetch";
import { env } from "@/env/server";

export const authProxyHandler = createProxyHandler({
  backendUrl: env.VITE_SERVER_URL,
  fetchFn: (req) => apiFetch(req),
  forwardedHeaders: true,
  logPrefix: "auth-proxy",
});

export const apiProxyHandler = createProxyHandler({
  backendUrl: env.VITE_SERVER_URL,
  fetchFn: (req) => apiFetch(req),
  forwardedHeaders: true,
  logPrefix: "api-proxy",
});
