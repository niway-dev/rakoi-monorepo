import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MarkdownContent } from "@rakoi/web-ui";

describe("MarkdownContent", () => {
  it("renders Markdown as headings, lists and links", () => {
    render(<MarkdownContent content={"## Trip\n\n- [Hotel](https://example.com)\n- Taxi"} />);

    expect(screen.getByRole("heading", { level: 2, name: "Trip" })).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByRole("link", { name: "Hotel" })).toHaveAttribute(
      "href",
      "https://example.com",
    );
  });

  // The reset, which the app loads, removes the markers of every list.
  it("keeps the numbers of ordered lists", () => {
    const css = readFileSync(resolve(__dirname, "../components/markdown-content.css"), "utf8");

    expect(css).toMatch(/\.markdown-content-v2 ol \{\s*list-style-type: decimal;/);
  });
});
