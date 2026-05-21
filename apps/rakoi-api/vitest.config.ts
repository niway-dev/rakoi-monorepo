import { defineConfig } from "vitest/config";
import { resolve } from "node:path";

export default defineConfig({
  resolve: {
    alias: {
      "cloudflare:workers": resolve(__dirname, "./src/test/cloudflare-workers-stub.ts"),
      "@": resolve(__dirname, "./src"),
    },
  },
  test: {
    name: "rakoi-api",
    environment: "node",
    globals: true,
    include: ["src/**/__tests__/**/*.test.ts"],
  },
});
