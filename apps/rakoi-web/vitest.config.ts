import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  plugins: [react(), tsconfigPaths()],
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
  },
});
