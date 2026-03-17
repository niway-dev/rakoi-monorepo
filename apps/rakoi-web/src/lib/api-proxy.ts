import { createProxyHandler } from "@rakoi/infra-cloudflare";
import { apiFetch } from "./api-fetch";

export const authProxyHandler = createProxyHandler({
  fetchFn: (req) => apiFetch(req),
  forwardedHeaders: true,
  logPrefix: "auth-proxy",
});

export const apiProxyHandler = createProxyHandler({
  fetchFn: (req) => apiFetch(req),
  forwardedHeaders: true,
  logPrefix: "api-proxy",
});
