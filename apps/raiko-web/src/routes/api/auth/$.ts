import { createFileRoute } from "@tanstack/react-router";
import { authProxyHandler } from "@/lib/api-proxy";

const handler = async ({ request }: { request: Request }) => authProxyHandler(request);

export const Route = createFileRoute("/api/auth/$")({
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
