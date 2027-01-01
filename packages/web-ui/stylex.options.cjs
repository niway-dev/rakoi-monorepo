/**
 * The shared StyleX options. Each web app spreads them in its own
 * `stylex.options.cjs` and adds what depends on the app folder; an app that
 * sets its own `aliases` must keep these ones.
 *
 * `dev: false` pins hashed class names in every environment, so the Babel pass
 * and the PostCSS-written CSS always agree. `rootDir` is absolute: Vitest runs
 * from the monorepo root, so a cwd-relative path would not resolve.
 */
const path = require("node:path");

const stylexOptions = {
  dev: false,
  runtimeInjection: false,
  styleResolution: "property-specificity",
  treeshakeCompensation: true,
  unstable_moduleResolution: { type: "commonJS", rootDir: __dirname },
  // The components import each other by package name.
  aliases: { "@rakoi/web-ui/*": [path.join(__dirname, "src/*")] },
};

module.exports = { stylexOptions };
