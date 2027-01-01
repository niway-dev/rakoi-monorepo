import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    name: "infra-rates",
    environment: "node",
    globals: true,
    include: ["src/**/__tests__/**/*.test.ts"],
  },
});
