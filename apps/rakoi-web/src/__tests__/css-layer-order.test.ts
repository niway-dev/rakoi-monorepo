// @vitest-environment node
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Tailwind and StyleX share one cascade. Whichever stylesheet the browser reads
 * first fixes the layer order, so both state it before anything else.
 * `properties` is Tailwind's own fallback layer and has to stay the lowest.
 * StyleX's `priority*` layers come after all of these, from `@stylex`.
 */
const LAYER_ORDER = "@layer properties, theme, reset, base, components, utilities;";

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

  it("keeps @stylex out of the stylesheet Tailwind parses", () => {
    expect(readFileSync(path.join(__dirname, "..", "index.css"), "utf8")).not.toMatch(
      /^@stylex\b/m,
    );
    expect(readFileSync(path.join(__dirname, "..", "stylex.css"), "utf8")).toMatch(/^@stylex;/m);
  });
});
