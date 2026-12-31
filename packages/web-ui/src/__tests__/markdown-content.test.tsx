import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MarkdownContent } from "@rakoi/web-ui/v2";

/** The class selectors a stylesheet styles. */
function classNames(cssPath: string) {
  const css = readFileSync(resolve(__dirname, cssPath), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  return new Set(css.match(/\.[a-z][\w-]*/g));
}

describe("MarkdownContent (v2)", () => {
  it("renders Markdown as headings, lists and links", () => {
    render(<MarkdownContent content={"## Trip\n\n- [Hotel](https://example.com)\n- Taxi"} />);

    expect(screen.getByRole("heading", { level: 2, name: "Trip" })).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByRole("link", { name: "Hotel" })).toHaveAttribute(
      "href",
      "https://example.com",
    );
  });

  // Both stylesheets are global, and the app loads the legacy one on every page.
  it("styles itself with class names the legacy stylesheet does not use", () => {
    const { container } = render(<MarkdownContent content="- one" variant="compact" />);
    const legacy = classNames("../legacy/components/markdown-content.css");
    const own = classNames("../components/markdown-content.css");

    expect([...own].filter((name) => legacy.has(name))).toEqual([]);
    for (const name of container.firstElementChild!.classList) expect(own).toContain(`.${name}`);
  });

  // Tailwind's preflight, which the app loads, removes the markers of every list.
  it("keeps the numbers of ordered lists", () => {
    const css = readFileSync(resolve(__dirname, "../components/markdown-content.css"), "utf8");

    expect(css).toMatch(/\.markdown-content-v2 ol \{\s*list-style-type: decimal;/);
  });
});
