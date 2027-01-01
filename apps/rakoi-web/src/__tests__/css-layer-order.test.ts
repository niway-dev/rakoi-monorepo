// @vitest-environment node
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Tailwind and StyleX share one cascade. Whichever stylesheet the browser reads
 * first fixes the layer order, so both state it before anything else.
 * `properties` is Tailwind's own fallback layer and has to stay the lowest.
 * `v2` holds the page styles of new screens and sits above `base` to beat the
 * legacy body styles. StyleX's `priority*` layers come after all of these, from
 * `@stylex`.
 */
const LAYER_ORDER = "@layer properties, theme, reset, base, v2, components, utilities;";

function firstStatement(file: string): string {
  const css = readFileSync(path.join(__dirname, "..", file), "utf8");
  return css
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .trim()
    .split("\n")[0]!;
}

describe("CSS cascade layer order", () => {
  it.each(["index.css", "stylex.css"])("%s declares the layer order first", (file) => {
    expect(firstStatement(file)).toBe(LAYER_ORDER);
  });

  it("loads the v2 theme with the app", () => {
    expect(readFileSync(path.join(__dirname, "..", "index.css"), "utf8")).toMatch(
      /^@import "@rakoi\/web-ui\/v2\/styles\.css";/m,
    );
  });

  // The highlight ring reads no theme variable: v2 sets `--accent` to a surface color.
  it("keeps the legacy highlight ring cyan", () => {
    const css = readFileSync(path.join(__dirname, "..", "index.css"), "utf8");
    expect(css).not.toContain("var(--accent");
  });

  it("keeps @stylex out of the stylesheet Tailwind parses", () => {
    expect(readFileSync(path.join(__dirname, "..", "index.css"), "utf8")).not.toMatch(
      /^@stylex\b/m,
    );
    expect(readFileSync(path.join(__dirname, "..", "stylex.css"), "utf8")).toMatch(/^@stylex;/m);
  });

  // A JS import ships the legacy sheet a second time, after the app's own CSS,
  // and its `fixed` then beats the app's `md:static` in production builds.
  it("loads the legacy styles from CSS only", () => {
    const entry = path.join(__dirname, "../../../../packages/web-ui/src/legacy/index.ts");
    expect(readFileSync(entry, "utf8")).not.toMatch(/^import ".*\.css";/m);
  });
});
