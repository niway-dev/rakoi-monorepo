/**
 * The shared StyleX options. Each web app spreads them in its own
 * `stylex.options.cjs` and adds what depends on the app folder.
 *
 * `dev: false` pins hashed class names in every environment, so the Babel pass
 * and the PostCSS-written CSS always agree. `rootDir` is absolute: Vitest runs
 * from the monorepo root, so a cwd-relative path would not resolve.
 */
const stylexOptions = {
  dev: false,
  runtimeInjection: false,
  styleResolution: "property-specificity",
  treeshakeCompensation: true,
  unstable_moduleResolution: { type: "commonJS", rootDir: __dirname },
};

module.exports = { stylexOptions };
