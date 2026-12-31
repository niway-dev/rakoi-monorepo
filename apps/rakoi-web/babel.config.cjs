/**
 * Read ONLY by @stylexjs/postcss-plugin, which parses the files in its
 * `include` globs with this config to find stylex.create calls. Vite and Vitest
 * get the StyleX plugin inline from their own configs instead.
 */
const { stylexOptions } = require("./stylex.options.cjs");

module.exports = {
  presets: ["@babel/preset-typescript", ["@babel/preset-react", { runtime: "automatic" }]],
  plugins: [["@stylexjs/babel-plugin", stylexOptions]],
};
