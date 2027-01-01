// @vitest-environment node
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The app has one stylesheet: web-ui's theme and global rules, the app's own,
 * and the atomic CSS of every `stylex.create`. Global rules live in `reset`,
 * declared first, so StyleX's `priority*` layers beat them. An unlayered rule
 * would beat every component style.
 */
const css = readFileSync(path.join(__dirname, "..", "index.css"), "utf8")
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .trim();

describe("the app stylesheet", () => {
  it("declares the layer order before anything else", () => {
    expect(css.split("\n")[0]).toBe("@layer reset;");
  });

  it("loads the theme and writes the StyleX rules", () => {
    expect(css).toMatch(/^@import "@rakoi\/web-ui\/v2\/styles\.css";/m);
    expect(css).toMatch(/^@stylex;/m);
  });

  it("keeps its own rules in the reset layer", () => {
    const outside = css
      .replace(/^@import .*$/gm, "")
      .replace(/^@layer reset;$/m, "")
      .replace(/^@stylex;$/m, "")
      .replace(/@layer reset \{[\s\S]*?\n\}/g, "");
    expect(outside.trim()).toBe("");
  });
});
