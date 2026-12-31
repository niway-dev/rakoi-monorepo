import * as stylex from "@stylexjs/stylex";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { wiringTokens } from "@/__tests__/stylex-wiring.stylex";

const styles = stylex.create({ label: { color: wiringTokens.ink, paddingBlock: 4 } });

describe("StyleX wiring", () => {
  // Without the Babel plugin `stylex.create` throws at runtime. The import goes
  // through the `@/*` alias, which StyleX resolves on its own (not tsconfig).
  it("compiles styles that read tokens imported through the app alias", () => {
    render(<span {...stylex.props(styles.label)}>styled</span>);

    expect(screen.getByText("styled").className).toMatch(/^x[0-9a-z]+( x[0-9a-z]+)+$/);
  });
});
