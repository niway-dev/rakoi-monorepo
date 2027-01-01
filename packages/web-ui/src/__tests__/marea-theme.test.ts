// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";
import postcss, { type Declaration, type Rule } from "postcss";
import { describe, expect, it } from "vitest";

/**
 * `lib/marea.css` sets the Rakoi palette over the variables the @niway
 * components read from `lib/tokens.css`. These tests resolve both files the way
 * the cascade does (same selectors, the later file wins) and check the result.
 */
const read = (path: string) => {
  const url = new URL(`../${path}`, import.meta.url);
  return existsSync(url) ? readFileSync(url, "utf8").replace(/\/\*[\s\S]*?\*\//g, "") : "";
};

const tokens = read("lib/tokens.css");
const marea = read("lib/marea.css");

type Scope = Record<string, string>;

function rules(css: string): Rule[] {
  const all: Rule[] = [];
  postcss.parse(css).walkRules((rule) => {
    all.push(rule);
  });
  return all;
}

/** The declarations of the rule whose selector list starts with `selector`. */
function block(css: string, selector: string): Scope {
  const start = css.indexOf(selector);
  if (start === -1) return {};
  const body = css.slice(css.indexOf("{", start) + 1, css.indexOf("}", start));
  return Object.fromEntries(
    [...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, name = "", value = ""]) => [
      name,
      value.replace(/\s+/g, " ").trim(),
    ]),
  );
}

const SELECTORS = { light: ":root,", dark: ".dark,", system: ":root:not(.light)" };

const effective = (theme: keyof typeof SELECTORS): Scope => ({
  ...block(tokens, SELECTORS.light),
  ...block(marea, SELECTORS.light),
  ...(theme === "light" ? {} : block(tokens, SELECTORS[theme])),
  ...(theme === "light" ? {} : block(marea, SELECTORS[theme])),
});

const themes = { light: effective("light"), dark: effective("dark"), system: effective("system") };

/** Substitutes `var()` references, using the fallback when a name is unset. */
function resolve(value: string, scope: Scope): string {
  const start = value.indexOf("var(");
  if (start === -1) return value;
  let depth = 0;
  let comma = -1;
  let end = start + 3;
  for (; end < value.length; end++) {
    if (value[end] === "(") depth++;
    else if (value[end] === ")" && --depth === 0) break;
    else if (value[end] === "," && depth === 1 && comma === -1) comma = end;
  }
  const name = value.slice(start + 4, comma === -1 ? end : comma).trim();
  const fallback = comma === -1 ? undefined : value.slice(comma + 1, end).trim();
  const found = scope[name] ?? fallback;
  if (found === undefined) throw new Error(`${name} is not set and has no fallback`);
  return resolve(value.slice(0, start) + found + value.slice(end + 1), scope);
}

type Rgba = [number, number, number, number];

function parse(color: string): Rgba {
  const hex = /^#([0-9a-f]{6})$/i.exec(color)?.[1];
  if (hex) {
    const [r = 0, g = 0, b = 0] = [0, 2, 4].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
    return [r, g, b, 1];
  }
  const rgba = /^rgba?\(([^)]+)\)$/i.exec(color)?.[1];
  if (rgba) {
    const [r = 0, g = 0, b = 0, a = 1] = rgba.split(",").map(Number);
    return [r, g, b, a];
  }
  // `color-mix(in oklab, C n%, transparent)` is C at n% alpha.
  const faded = /^color-mix\(in oklab, (#[0-9a-f]{6}) (\d+)%, transparent\)$/i.exec(color);
  if (faded) {
    const [r, g, b] = parse(faded[1]!);
    return [r, g, b, Number(faded[2]) / 100];
  }
  throw new Error(`cannot read the color ${color}`);
}

const over = ([r, g, b, a]: Rgba, [br, bg, bb]: Rgba): Rgba => [
  r * a + br * (1 - a),
  g * a + bg * (1 - a),
  b * a + bb * (1 - a),
  1,
];

function luminance([r, g, b]: Rgba): number {
  const [lr = 0, lg = 0, lb = 0] = [r, g, b].map((value) => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

/**
 * Contrast of `front` on `back`. A translucent `back` is composited over
 * `under`, as it is on screen.
 */
function contrast(theme: Scope, front: string, back: string, under = "--background"): number {
  const color = (name: string) => parse(resolve(`var(${name})`, theme));
  const behind = over(color(back), color(under));
  const [high, low] = [luminance(over(color(front), behind)), luminance(behind)].sort(
    (a, b) => b - a,
  ) as [number, number];
  return (high + 0.05) / (low + 0.05);
}

const themeNames = ["light", "dark", "system"] as const;

// A weaker or missing selector here would let the @niway defaults through.
describe("the theme selectors", () => {
  it("are the ones tokens.css uses, in the same media block", () => {
    const colorRules = (css: string) => {
      const found: { media: string | undefined; selectors: string[] }[] = [];
      postcss.parse(css).walkDecls("--background", ({ parent }) => {
        if (parent?.type !== "rule") return;
        const rule = parent as postcss.Rule;
        const media = rule.parent?.type === "atrule" ? (rule.parent as postcss.AtRule) : undefined;
        found.push({ media: media?.params, selectors: rule.selectors });
      });
      return found;
    };

    expect(colorRules(tokens)).toHaveLength(3);
    expect(colorRules(marea)).toEqual(colorRules(tokens));
  });
});

describe("the variables v2 components read", () => {
  // Every `var(--x)` with no fallback has to come from a theme file.
  const sources = [
    "lib/tokens.stylex.ts",
    "lib/rakoi.stylex.ts",
    "styles.css",
    "components/markdown-content.css",
  ];
  const required = [
    ...new Set(
      sources.flatMap((file) =>
        [...read(file).matchAll(/var\((--[\w-]+)\s*\)/g)].map((match) => match[1]!),
      ),
    ),
  ];

  it("finds them", () => {
    expect(required).toEqual(expect.arrayContaining(["--primary", "--input", "--cyan", "--ink"]));
  });

  it.each(themeNames)("are all defined in the %s theme", (name) => {
    expect(required.filter((variable) => !(variable in themes[name]))).toEqual([]);
  });
});

describe("marea.css", () => {
  const dark = block(marea, SELECTORS.dark);

  it("uses the same dark values for the .dark class and the system setting", () => {
    expect(block(marea, SELECTORS.system)).toEqual(dark);
  });

  // A color left to tokens.css would be the @niway zinc default, not Marea.
  it("sets every color tokens.css sets, in both themes", () => {
    // Nothing in the design has charts or its own elevation scale yet.
    const kept = /^--(chart|shadow)-/;
    const colors = Object.keys(block(tokens, SELECTORS.dark)).filter((name) => !kept.test(name));
    expect(colors.filter((name) => !(name in block(marea, SELECTORS.light)))).toEqual([]);
    expect(colors.filter((name) => !(name in dark))).toEqual([]);
  });

  // A light value without a dark one also wins in dark mode.
  it("gives a dark value to every color it sets for light", () => {
    const light = block(marea, SELECTORS.light);
    const missing = Object.keys(light).filter(
      (name) => /^(#|rgba?\()/.test(light[name]!) && !(name in dark),
    );
    expect(missing).toEqual([]);
  });

  it.each([
    ["--background", "#f5fcfe", "#07080b"],
    ["--foreground", "#0b1f2a", "#f2f7f9"],
    ["--card", "#ffffff", "#0f1217"],
    ["--popover", "#ffffff", "#0f1217"],
    ["--muted", "#e3f0f4", "#171b21"],
    ["--muted-foreground", "#51636c", "#98a5ad"],
    ["--primary", "#ddf3f9", "#0d272e"],
    ["--primary-foreground", "#0b5f73", "#6fe3f5"],
    ["--border", "#cfe3e9", "#20262d"],
    ["--ring", "#0b7c95", "#32d3ee"],
    ["--overlay", "rgba(4, 20, 27, 0.5)", "rgba(0, 0, 0, 0.66)"],
    ["--cyan", "#32d3ee", "#32d3ee"],
    ["--ink", "#04141b", "#04141b"],
    ["--wink-text", "#6c2bff", "#a98bff"],
  ])("takes %s from the design", (name, light, darkValue) => {
    const value = (theme: Scope) => resolve(`var(${name})`, theme).toLowerCase();
    expect(value(themes.light)).toBe(light);
    expect(value(themes.dark)).toBe(darkValue);
  });

  it("uses Geist", () => {
    expect(themes.light["--font-sans"]).toMatch(/^"Geist Variable"/);
    expect(themes.light["--font-mono"]).toMatch(/^"Geist Mono Variable"/);
  });

  // The design fills the checked box with solid cyan, unlike its quiet buttons.
  it("fills a checked checkbox with cyan and an ink mark", () => {
    const checkbox = block(marea, '[data-slot="checkbox"]');
    expect(checkbox).toMatchObject({
      "--primary": "var(--cyan)",
      "--primary-border": "var(--cyan)",
      "--primary-foreground": "var(--ink)",
    });
  });

  // A side sheet in the design is a page surface, not a card.
  it("gives a sheet the page color", () => {
    expect(block(marea, '[data-slot="sheet-content"]')).toMatchObject({
      "--popover": "var(--background)",
      "--popover-foreground": "var(--foreground)",
    });
  });

  // Screens that are not v2 reset `color-scheme` on the root, and the sheet would inherit it:
  // a black calendar icon on the dark theme.
  it("draws the native controls of a sheet in the dark theme", () => {
    const dark = rules(marea).filter((rule) =>
      rule.selector.includes('[data-slot="sheet-content"]'),
    );
    const schemes = dark.flatMap((rule) =>
      rule.nodes
        .filter((node) => node.type === "decl" && node.prop === "color-scheme")
        .map((node) => [rule.selector, (node as Declaration).value]),
    );
    expect(schemes).toEqual([
      [':is(.dark, [data-theme="dark"]) [data-slot="sheet-content"]', "dark"],
      [':root:not(.light):not([data-theme="light"]) [data-slot="sheet-content"]', "dark"],
    ]);
  });

  it("rounds a segmented tab list like a control", () => {
    expect(block(marea, '[data-slot="tabs-list"]')).toMatchObject({
      "--radius-lg": "var(--radius-md)",
    });
  });

  it.each(themeNames)("keeps the active sidebar item visible in %s", (name) => {
    const theme = themes[name];
    const sidebar = resolve("var(--sidebar-background)", theme);
    const active = resolve("var(--sidebar-active-background)", theme);
    const hover = resolve("var(--accent)", theme);
    expect(new Set([sidebar, active, hover]).size).toBe(3);
  });
});

describe.each(themeNames)("contrast in the %s theme", (name) => {
  const theme = themes[name];

  // WCAG 1.4.3, text.
  it.each([
    ["--foreground", "--background"],
    ["--foreground", "--muted"],
    ["--card-foreground", "--card"],
    ["--popover-foreground", "--popover"],
    ["--primary-foreground", "--primary"],
    ["--secondary-foreground", "--secondary"],
    ["--accent-foreground", "--accent"],
    ["--muted-foreground", "--background"],
    ["--muted-foreground", "--card"],
    ["--muted-foreground", "--muted"],
    ["--primary-text", "--background"],
    ["--primary-text", "--card"],
    ["--destructive", "--background"],
    ["--destructive", "--card"],
    ["--text-accent", "--background"],
    ["--text-accent", "--card"],
    ["--text-accent", "--surface-hover"],
    ["--wink-text", "--background"],
    ["--wink-text", "--card"],
    ["--ink", "--cyan"],
    ["--ink", "--cyan-deep"],
    ["--tabs-active-foreground", "--tabs-active-background"],
  ])("%s on %s reaches 4.5:1", (front, back) => {
    const scope = { "--tabs-active-foreground": theme["--foreground"]!, ...theme };
    expect(contrast(scope, front, back)).toBeGreaterThanOrEqual(4.5);
  });

  // The destructive button and badge: red text on a faint red fill.
  it.each(["--background", "--card"])("destructive text on its fill over %s", (under) => {
    const scope = {
      ...theme,
      "--fill": "color-mix(in oklab, var(--destructive) 10%, transparent)",
    };
    expect(contrast(scope, "--destructive", "--fill", under)).toBeGreaterThanOrEqual(4.5);
  });

  it("white on the violet count badge reaches 4.5:1", () => {
    expect(
      contrast({ ...theme, "--white": "#ffffff" }, "--white", "--wink"),
    ).toBeGreaterThanOrEqual(4.5);
  });

  // WCAG 1.4.11, the parts that identify a control or its state.
  it.each([
    ["--input", "--background"],
    ["--input", "--card"],
    ["--input", "--popover"],
    ["--input", "--muted"],
    ["--ring", "--background"],
    ["--ring", "--card"],
    ["--switch-thumb", "--switch-track"],
    ["--switch-thumb-checked", "--switch-track-checked"],
  ])("%s against %s reaches 3:1", (front, back) => {
    // The fallback `tokens.stylex.ts` gives an unchecked switch's thumb.
    const scope = { "--switch-thumb": "var(--muted-foreground)", ...theme };
    expect(contrast(scope, front, back)).toBeGreaterThanOrEqual(3);
  });
});
