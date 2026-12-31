// @vitest-environment node
import { readFileSync } from "node:fs";
import postcss, { type AtRule, type Rule } from "postcss";
import { describe, expect, it } from "vitest";

/** `@rakoi/web-ui/v2/styles.css`, loaded by an app that still has legacy screens. */
const root = postcss.parse(readFileSync(new URL("../styles.css", import.meta.url), "utf8"));

const imports = root.nodes
  .filter((node): node is AtRule => node.type === "atrule" && node.name === "import")
  .map((node) => node.params.replaceAll('"', ""));

const rules: Rule[] = [];
root.walkRules((rule) => {
  rules.push(rule);
});

describe("the v2 stylesheet", () => {
  it("loads Geist, then the @niway defaults, then Marea over them", () => {
    expect(imports).toEqual([
      "@fontsource-variable/geist",
      "@fontsource-variable/geist-mono",
      "./lib/tokens.css",
      "./lib/marea.css",
    ]);
  });

  // Legacy screens share the document: a bare `body` or `*` rule would restyle them.
  it("styles only documents that contain a v2 screen", () => {
    expect(rules.length).toBeGreaterThan(0);
    const unscoped = rules
      .flatMap((rule) => rule.selectors)
      .filter((selector) => !selector.includes('[data-ui="v2"]'));
    expect(unscoped).toEqual([]);
  });

  // tokens.css sets `color-scheme`, which changes the native controls of any screen.
  it("leaves the color scheme of legacy screens alone", () => {
    const reset = rules.find((rule) => rule.selector.includes(':not(:has([data-ui="v2"]))'));
    expect(reset?.toString()).toMatch(/color-scheme:\s*normal/);
    // Unlayered like tokens.css, and above its `:root:not(.light):not([data-theme])`.
    expect(reset?.parent?.type).toBe("root");
    expect(reset?.selector.match(/:root/g)?.length).toBeGreaterThanOrEqual(3);
  });
});
