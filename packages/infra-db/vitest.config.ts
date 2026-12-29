import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    name: "infra-db",
    environment: "node",
    globals: true,
    include: ["src/**/__tests__/**/*.test.ts"],
  },
});
