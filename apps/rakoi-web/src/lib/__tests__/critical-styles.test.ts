// @vitest-environment node
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { criticalStyles } from "@/lib/critical-styles";

/**
 * The colors painted before any stylesheet loads. They repeat the theme's, so
 * that nothing flashes when the stylesheet arrives.
 */
const marea = readFileSync(
  path.join(__dirname, "../../../../../packages/web-ui/src/lib/marea.css"),
  "utf8",
);

function themeColor(selector: string, name: string): string {
  const block = marea.slice(marea.indexOf(selector));
  return new RegExp(`${name}:\\s*(#[0-9a-f]{6});`, "i").exec(block)![1]!.toLowerCase();
}

function paintedRule(theme: "light" | "dark"): string {
  const start = criticalStyles.indexOf(`html.${theme}`);
  return criticalStyles.slice(start, criticalStyles.indexOf("}", start)).toLowerCase();
}

describe("critical styles", () => {
  it.each([
    ["light", ":root,"],
    ["dark", ".dark,"],
  ] as const)("paint the %s page with the theme's colors", (theme, selector) => {
    const rule = paintedRule(theme);

    expect(rule).toContain(`background-color: ${themeColor(selector, "--background")};`);
    expect(rule).toContain(`color: ${themeColor(selector, "--foreground")};`);
  });
});
