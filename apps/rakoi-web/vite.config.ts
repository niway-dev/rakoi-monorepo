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
    viteReact({ babel: { plugins: [["@stylexjs/babel-plugin", stylexOptions]] } }),
  ],
  server: {
    port: 3001,
  },
  build: {
    rollupOptions: {
      external: ["cloudflare:workers"],
    },
  },
});
