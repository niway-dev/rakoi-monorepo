import { createFileRoute } from "@tanstack/react-router";
import { apiProxyHandler } from "@/lib/api-proxy";

const handler = async ({ request }: { request: Request }) => apiProxyHandler(request);

export const Route = createFileRoute("/api/v1/$")({
  server: {
    handlers: {
      GET: handler,
      POST: handler,
      PUT: handler,
      PATCH: handler,
      DELETE: handler,
    },
  },
});
