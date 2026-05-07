import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    name: "api-contract",
    environment: "node",
    globals: true,
    include: ["src/**/__tests__/**/*.test.ts"],
  },
});
