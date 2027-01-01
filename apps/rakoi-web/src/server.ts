import handler, { createServerEntry } from "@tanstack/react-start/server-entry";
import { withSecurityHeaders } from "./lib/security-headers";

// A server entry rather than Start request middleware: middleware sees redirects
// before they are resolved and never sees some early responses.
export default createServerEntry({
  async fetch(...args) {
    return withSecurityHeaders(await handler.fetch(...args));
  },
});
