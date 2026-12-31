import { createRequire } from "node:module";
import react from "@vitejs/plugin-react";
import { defineConfig, type ViteUserConfig } from "vitest/config";

const require = createRequire(import.meta.url);
const { stylexOptions } = require("./stylex.options.cjs") as {
  stylexOptions: Record<string, unknown>;
};

// Vitest runs from the monorepo root, where Babel cannot resolve the plugin by
// name, so it gets the resolved path.
const stylexBabel = [require.resolve("@stylexjs/babel-plugin"), stylexOptions];

// Same type bridge as apps/rakoi-web/vitest.config.ts: vitest 2 types Vite 5
// while the React plugin is on Vite 7.
const plugins = [
  react({ babel: { plugins: [stylexBabel] } }),
] as unknown as ViteUserConfig["plugins"];

export default defineConfig({
  plugins,
  resolve: {
    // One React for the components and for `@base-ui/react`.
    dedupe: ["react", "react-dom", "@base-ui/react"],
  },
  test: {
    name: "web-ui",
    environment: "jsdom",
    include: ["src/**/__tests__/**/*.test.{ts,tsx}"],
    setupFiles: ["./src/__tests__/setup.ts"],
  },
});
