import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { SegmentedControl } from "../segmented-control";

describe("SegmentedControl options", () => {
  it("cannot pick a disabled option, and carries an option's test id", async () => {
    const pick = vi.fn();
    render(
      <SegmentedControl
        label="Repeats"
        value="none"
        onValueChange={pick}
        options={[
          { value: "none", label: "No", testId: "repeat-none" },
          { value: "monthly", label: "Every month", disabled: true },
        ]}
      />,
    );

    const monthly = screen.getByRole("tab", { name: "Every month" });
    expect(monthly).toHaveAttribute("aria-disabled", "true");
    await userEvent.setup().click(monthly);
    expect(pick).not.toHaveBeenCalled();
    expect(screen.getByTestId("repeat-none")).toBe(screen.getByRole("tab", { name: "No" }));
  });
});
