import { defineConfig } from "tsdown";

export default defineConfig({
  entry: {
    groups: "src/groups/index.ts",
    expenses: "src/expenses/index.ts",
    settlements: "src/settlements/index.ts",
    payments: "src/payments/index.ts",
    rates: "src/rates/index.ts",
    recurring: "src/recurring/index.ts",
    services: "src/services.ts",
    errors: "src/errors/index.ts",
    wallet: "src/wallet/index.ts",
    inbox: "src/inbox/index.ts",
  },

  exports: {
    devExports: true,
  },
  format: ["esm"],

  outDir: "dist",
  clean: true,
  sourcemap: true,

  dts: true,

  external: [/^@rakoi\/.*/],

  target: "es2022",

  treeshake: true,
  minify: false,
});
