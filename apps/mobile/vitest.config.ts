import { defineConfig } from "vitest/config";

// Only pure logic is unit-tested here (money/format + split math). RN component
// tests would need jest-expo/RNTL and are out of scope for this rig.
export default defineConfig({
  test: {
    include: ["lib/**/*.test.ts", "features/**/*.test.ts"],
    environment: "node",
    // Processed by Vite so `vi.mock` reaches the native modules the Expo client imports.
    server: { deps: { inline: ["@better-auth/expo"] } },
  },
});
