import { defineConfig } from "vitest/config";
import { resolve } from "node:path";

// Integration tests for rakoi-api. Run them against a real Neon test branch
// via the root scripts (`bun run test:integration`), which loads `.env.test`
// through dotenvx so DATABASE_URL is set before the Hono app is imported.
export default defineConfig({
  resolve: {
    alias: {
      "cloudflare:workers": resolve(__dirname, "./src/test/cloudflare-workers-stub.ts"),
      "@": resolve(__dirname, "./src"),
    },
  },
  root: __dirname,
  test: {
    name: "rakoi-api-integration",
    environment: "node",
    globals: true,
    include: ["src/test/*.test.ts"],
    setupFiles: ["src/test/slow-network.setup.ts"],
    // Integration tests hit a real DB — run serially to avoid the parallel
    // unique-constraint collisions that show up when Better Auth + Drizzle
    // create users from multiple workers against the same Neon branch.
    fileParallelism: false,
    // Room for one test to lose a connection (10 s each) and still finish.
    testTimeout: 60_000,
  },
});
