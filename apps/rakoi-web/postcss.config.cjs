/**
 * `@stylexjs/postcss-plugin` scans the StyleX sources listed in `include` and
 * writes their atomic CSS where a stylesheet says `@stylex;` (src/stylex.css).
 * A file outside these globs renders unstyled while build and type-check stay
 * green.
 */
const { stylexOptions } = require("./stylex.options.cjs");

module.exports = {
  plugins: {
    "@stylexjs/postcss-plugin": {
      ...stylexOptions,
      // The globs resolve from here, whatever directory the command runs in.
      cwd: __dirname,
      include: ["src/**/*.{ts,tsx}", "../../packages/web-ui/src/**/*.{ts,tsx}"],
      exclude: ["**/__tests__/**"],
      useCSSLayers: true,
    },
  },
};
