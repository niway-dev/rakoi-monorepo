import { createRequire } from "node:module";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";
import { cloudflare } from "@cloudflare/vite-plugin";

// The StyleX options are shared with babel.config.cjs and postcss.config.cjs.
const require = createRequire(import.meta.url);
const { stylexOptions } = require("./stylex.options.cjs") as {
  stylexOptions: Record<string, unknown>;
};

// Resolved path, so Vite also works when it starts from the monorepo root.
const stylexBabel = [require.resolve("@stylexjs/babel-plugin"), stylexOptions];

export default defineConfig({
  plugins: [
    tailwindcss(),
    tsconfigPaths(),
    tanstackStart({
      router: {
        routeFileIgnorePattern: "(__tests__|\\.test\\.|\\.spec\\.)",
      },
    }),
    cloudflare({ viteEnvironment: { name: "ssr" }, inspectorPort: 9232 }),
    viteReact({ babel: { plugins: [stylexBabel] } }),
  ],
  resolve: {
    // web-ui ships source and resolves its own copies of these, but React and
    // Base UI share state through context, so the app must load only one.
    dedupe: ["react", "react-dom", "@base-ui/react"],
  },
  server: {
    port: 3001,
  },
  build: {
    rollupOptions: {
      external: ["cloudflare:workers"],
    },
  },
});
