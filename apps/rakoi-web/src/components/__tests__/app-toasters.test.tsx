import { describe, it, expect } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { toast } from "@rakoi/web-ui/v2";

import { AppToasters } from "../app-toasters";

describe("<AppToasters />", () => {
  it("shows a toast", async () => {
    render(<AppToasters />);
    act(() => {
      toast.error("Invalid email or password");
    });
    expect(await screen.findByText("Invalid email or password")).toBeInTheDocument();
  });
});
