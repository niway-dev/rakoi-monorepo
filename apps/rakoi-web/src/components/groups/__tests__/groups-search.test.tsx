import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { GroupsSearch } from "../groups-search";

describe("GroupsSearch", () => {
  it("renders the input with the value", () => {
    render(<GroupsSearch value="abc" onChange={() => {}} />);
    expect(screen.getByPlaceholderText(/Search groups/i)).toHaveValue("abc");
  });

  it("calls onChange when typing", () => {
    const onChange = vi.fn();
    render(<GroupsSearch value="" onChange={onChange} />);
    fireEvent.change(screen.getByPlaceholderText(/Search groups/i), { target: { value: "playa" } });
    expect(onChange).toHaveBeenCalledWith("playa");
  });
});
