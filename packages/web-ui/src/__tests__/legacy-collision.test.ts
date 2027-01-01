// @vitest-environment node
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import postcss from "postcss";
import { compile } from "tailwindcss";
import { describe, expect, it } from "vitest";

/**
 * Legacy Tailwind and the v2 theme load into one document. A custom property
 * both set on the root has one value for both, so one set of screens would be
 * silently restyled by the other.
 */
const require = createRequire(import.meta.url);
const srcDir = join(dirname(fileURLToPath(import.meta.url)), "..");

async function compileLegacy(candidates: string[]): Promise<string> {
  const entry = join(srcDir, "legacy/styles.css");
  const compiler = await compile(readFileSync(entry, "utf8"), {
    base: dirname(entry),
    loadStylesheet: async (id, base) => {
      // Fonts are `@font-face` only, and resolve through package exports.
      if (id.startsWith("@fontsource")) return { path: id, base, content: "" };
      const path =
        id === "tailwindcss"
          ? require.resolve("tailwindcss/index.css")
          : id === "tw-animate-css"
            ? join(srcDir, "../node_modules/tw-animate-css/dist/tw-animate.css")
            : join(base, id);
      return { path, base: dirname(path), content: readFileSync(path, "utf8") };
    },
  });
  return compiler.build(candidates);
}

/** The custom properties set on the document root. */
function rootProperties(css: string): Set<string> {
  const names = new Set<string>();
  postcss.parse(css).walkDecls(/^--/, (declaration) => {
    const rule = declaration.parent;
    if (rule?.type === "rule" && /(^|,)\s*(:root|:host|html|\.dark|\.light)/.test(rule.selector)) {
      names.add(declaration.prop);
    }
  });
  return names;
}

const themeNames = rootProperties(
  ["lib/tokens.css", "lib/marea.css"]
    .map((file) => join(srcDir, file))
    .filter((file) => existsSync(file))
    .map((file) => readFileSync(file, "utf8"))
    .join("\n"),
);

// Every utility that reads a variable name the v2 theme also uses.
const radii = ["-xs", "-sm", "-md", "-lg", "-xl", "-2xl", "-3xl"].map((size) => `rounded${size}`);
const candidates = [
  "font-sans",
  "font-mono",
  "font-body",
  "font-display",
  "shadow-sm",
  "shadow-md",
  "shadow-lg",
  "bg-accent",
  "text-muted",
  "border-border",
  ...radii,
];

describe("legacy styles beside the v2 theme", () => {
  it("emit none of the variables the v2 theme sets", async () => {
    const css = await compileLegacy(candidates);

    expect(css).toContain(".rounded-lg");
    expect([...rootProperties(css)].filter((name) => themeNames.has(name))).toEqual([]);
  });

  it("keep their own font and radius values in the utilities", async () => {
    const css = await compileLegacy(candidates);

    expect(css).toMatch(/\.font-sans\s*{\s*font-family:\s*"Inter Variable"/);
    expect(css).toMatch(/\.rounded-sm\s*{\s*border-radius:\s*6px/);
    expect(css).toMatch(/\.rounded-md\s*{\s*border-radius:\s*8px/);
    expect(css).toMatch(/\.rounded-lg\s*{\s*border-radius:\s*10px/);
    expect(css).toMatch(/\.rounded-xl\s*{\s*border-radius:\s*14px/);
    expect(css).toMatch(/\.rounded-2xl\s*{\s*border-radius:\s*16px/);
  });

  // Tailwind's preflight takes the page and code fonts from these two names.
  it("never read a font or radius variable the v2 theme sets", async () => {
    const css = await compileLegacy(candidates);
    const read = [...css.matchAll(/var\((--(?:font|radius)-[\w-]+)/g)].map((match) => match[1]!);

    expect(read.filter((name) => themeNames.has(name))).toEqual([]);
  });

  // Once the v2 theme is loaded these names hold Marea values.
  it("no legacy component reads a v2 radius or font", () => {
    const files = readdirSync(join(srcDir, "legacy"), { recursive: true, encoding: "utf8" }).filter(
      (file) => file.endsWith(".tsx"),
    );
    expect(files).toContain(join("components", "sonner.tsx"));
    const readers = files.filter((file) =>
      /var\(--(radius|font)-/.test(readFileSync(join(srcDir, "legacy", file), "utf8")),
    );
    expect(readers).toEqual([]);
  });
});
