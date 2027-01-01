/**
 * This app's StyleX options. The Babel plugin (vite.config.ts and
 * vitest.config.ts), babel.config.cjs and postcss.config.cjs all read this one
 * object, so the class names they emit always match.
 */
const path = require("node:path");
const { stylexOptions: shared } = require("../../packages/web-ui/stylex.options.cjs");

const stylexOptions = {
  ...shared,
  unstable_moduleResolution: { type: "commonJS", rootDir: __dirname },
  // The StyleX resolver does not read tsconfig `paths`; mirror the app's alias
  // next to web-ui's package-name alias.
  aliases: { ...shared.aliases, "@/*": [path.join(__dirname, "src/*")] },
};

module.exports = { stylexOptions };
