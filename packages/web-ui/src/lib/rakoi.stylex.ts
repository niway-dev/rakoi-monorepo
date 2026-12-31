import * as stylex from "@stylexjs/stylex";

/**
 * The colors the @niway token names do not cover, set in `marea.css`.
 * Cyan fills only the amount card; violet (`wink`) is a small accent.
 */
export const brand = stylex.defineConsts({
  cyan: "var(--cyan)",
  cyanDeep: "var(--cyan-deep)",
  /** Text and marks on cyan, in both themes. */
  ink: "var(--ink)",
  /** Violet as a fill, with white on it. */
  wink: "var(--wink)",
  /** Violet as text on the page. */
  winkText: "var(--wink-text)",
  textAccent: "var(--text-accent)",
  surfaceHover: "var(--surface-hover)",
  borderStrong: "var(--border-strong)",
});
