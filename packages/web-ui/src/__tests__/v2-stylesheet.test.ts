// @vitest-environment node
import { readFileSync } from "node:fs";
import postcss, { type AtRule, type Node, type Rule } from "postcss";
import { describe, expect, it } from "vitest";

const parse = (file: string) => postcss.parse(readFileSync(new URL(file, import.meta.url), "utf8"));

/** `@rakoi/web-ui/v2/styles.css`, the one stylesheet of the apps. */
const sheet = parse("../styles.css");
const reset = parse("../lib/reset.css");

const imports = sheet.nodes
  .filter((node): node is AtRule => node.type === "atrule" && node.name === "import")
  .map((node) => node.params.replaceAll('"', ""));

const rules: Rule[] = [];
for (const root of [reset, sheet]) root.walkRules((rule) => void rules.push(rule));

const inResetLayer = (node: Node | undefined): boolean => {
  if (!node || node.type === "root") return false;
  const { name, params } = node as AtRule;
  return (
    (node.type === "atrule" && name === "layer" && params === "reset") || inResetLayer(node.parent)
  );
};

describe("the stylesheet", () => {
  it("loads Geist, the @niway defaults, Marea over them, then the reset", () => {
    expect(imports).toEqual([
      "@fontsource-variable/geist",
      "@fontsource-variable/geist-mono",
      "./lib/tokens.css",
      "./lib/marea.css",
      "./lib/reset.css",
    ]);
  });

  // An unlayered rule beats every StyleX style.
  it("keeps every global rule in the reset layer", () => {
    expect(rules.length).toBeGreaterThan(0);
    expect(rules.filter((rule) => !inResetLayer(rule)).map((rule) => rule.selector)).toEqual([]);
  });

  it("styles every screen", () => {
    expect(rules.flatMap((rule) => rule.selectors).filter((s) => s.includes("data-ui"))).toEqual(
      [],
    );
  });

  // tokens.css and marea.css set it for light and dark.
  it("leaves the color scheme to the theme", () => {
    const declared: string[] = [];
    for (const root of [reset, sheet]) {
      root.walkDecls("color-scheme", (decl) => void declared.push(decl.value));
    }
    expect(declared).toEqual([]);
  });

  // The components were drawn against these: without them headings, lists,
  // buttons and images take the browser's own spacing and look.
  it("clears the browser's default spacing and control styles", () => {
    const declared = (selector: string) => {
      const decls: Record<string, string> = {};
      for (const rule of rules.filter((r) => r.selectors.includes(selector))) {
        rule.walkDecls((decl) => void (decls[decl.prop] = decl.value));
      }
      return decls;
    };
    expect(declared("*")).toMatchObject({ margin: "0", padding: "0", "box-sizing": "border-box" });
    expect(declared("button")).toMatchObject({ "background-color": "transparent" });
    expect(declared("img")).toMatchObject({ display: "block" });
  });
});
