import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { SegmentedControl, SegmentedPanel } from "../segmented-control";

function Example() {
  const [value, setValue] = useState<"mine" | "people">("mine");
  return (
    <SegmentedControl
      label="View"
      value={value}
      onValueChange={setValue}
      options={[
        { value: "mine", label: "My share" },
        { value: "people", label: "By person" },
      ]}
    >
      <SegmentedPanel value="mine">mine panel</SegmentedPanel>
      <SegmentedPanel value="people">people panel</SegmentedPanel>
    </SegmentedControl>
  );
}

describe("SegmentedControl", () => {
  it("names the list and marks the selected option", () => {
    render(<Example />);

    expect(screen.getByRole("tablist", { name: "View" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "My share" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("mine panel");
  });

  it("moves the selection with the arrow keys", async () => {
    const user = userEvent.setup();
    render(<Example />);

    await user.tab();
    await user.keyboard("{ArrowRight}");

    const people = screen.getByRole("tab", { name: "By person" });
    expect(people).toHaveFocus();
    expect(people).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("people panel");

    await user.keyboard("{ArrowLeft}");
    expect(screen.getByRole("tab", { name: "My share" })).toHaveAttribute("aria-selected", "true");
  });
});
