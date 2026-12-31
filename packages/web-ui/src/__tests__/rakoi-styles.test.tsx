import * as stylex from "@stylexjs/stylex";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { text } from "@rakoi/web-ui/lib/rakoi-text.stylex";
import { brand } from "@rakoi/web-ui/lib/rakoi.stylex";

// No `stylex.create` here: apps compile every file in this package into their CSS.
describe("Rakoi styles", () => {
  it("names a theme variable for each brand color", () => {
    expect(brand).toMatchObject({
      cyan: "var(--cyan)",
      cyanDeep: "var(--cyan-deep)",
      ink: "var(--ink)",
      wink: "var(--wink)",
      winkText: "var(--wink-text)",
      textAccent: "var(--text-accent)",
      surfaceHover: "var(--surface-hover)",
      borderStrong: "var(--border-strong)",
    });
  });

  // StyleX compiles these at build time; an import it cannot follow throws here.
  it.each(["amount", "amountUnit", "figure", "title"] as const)("applies the %s style", (name) => {
    render(<span {...stylex.props(text[name])}>styled</span>);

    expect(screen.getByText("styled").className).toMatch(/x[0-9a-z]+/);
  });
});
