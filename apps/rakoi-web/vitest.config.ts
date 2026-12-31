import { createRequire } from "node:module";
import { defineConfig, type ViteUserConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";

const require = createRequire(import.meta.url);
const { stylexOptions } = require("./stylex.options.cjs") as {
  stylexOptions: Record<string, unknown>;
};

// Vitest runs from the monorepo root, where Babel cannot resolve the plugin by
// name, so it gets the resolved path.
const stylexBabel = [require.resolve("@stylexjs/babel-plugin"), stylexOptions];

// vitest@^2 bundles Vite 5 types while @vitejs/plugin-react@^5 and the
// workspace vite catalog are on Vite 7. The plugin instances are runtime-
// compatible; we cast to bridge the type-only mismatch until vitest is
// upgraded to v3 (which natively supports Vite 7 types).
const plugins = [
  react({ babel: { plugins: [stylexBabel] } }),
  tsconfigPaths(),
] as unknown as ViteUserConfig["plugins"];

export default defineConfig({
  plugins,
  resolve: {
    // Resolve workspace packages like @rakoi/web-ui via their `development`
    // condition (source) instead of the pre-built `dist/` so vitest uses a
    // single React copy and JSX runtime.
    conditions: ["development", "import", "module", "browser", "default"],
    dedupe: ["react", "react-dom", "@base-ui/react"],
  },
  test: {
    name: "rakoi-web",
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/__tests__/setup.ts"],
    include: ["src/**/__tests__/**/*.test.{ts,tsx}"],
    exclude: ["e2e/**", "node_modules/**", ".vinxi/**", ".output/**", "dist/**"],
    env: {
      VITE_PUBLIC_POSTHOG_KEY: "phc_test_key_not_real",
      VITE_PUBLIC_POSTHOG_HOST: "http://localhost:8000",
    },
  },
});
