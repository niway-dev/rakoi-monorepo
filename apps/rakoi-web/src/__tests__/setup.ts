import "@testing-library/jest-dom/vitest";
import { afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";

vi.mock("@tanstack/react-start", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-start")>();
  return {
    ...actual,
    createIsomorphicFn: () => {
      let clientImpl: (() => unknown) | undefined;
      let serverImpl: (() => unknown) | undefined;
      const fn = (() => {
        const impl = typeof window !== "undefined" ? clientImpl : serverImpl;
        return impl?.();
      }) as (() => unknown) & {
        client: (impl: () => unknown) => typeof fn;
        server: (impl: () => unknown) => typeof fn;
      };
      fn.client = (impl) => {
        clientImpl = impl;
        return fn;
      };
      fn.server = (impl) => {
        serverImpl = impl;
        return fn;
      };
      return fn;
    },
  };
});

vi.mock("@tanstack/react-start/server", () => ({
  getRequestHeaders: () => new Headers(),
  getRequestUrl: () => new URL("http://localhost:3001"),
}));

vi.mock("@/lib/api-fetch", () => ({
  apiFetch: (req: Request) => globalThis.fetch(req),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.useRealTimers();
});
