import { afterAll, beforeAll, describe, it, expect, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { toast as legacyToast } from "sonner";
import { toast } from "@rakoi/web-ui/v2";

import { AppToasters } from "../app-toasters";

describe("<AppToasters />", () => {
  // sonner reads the color scheme preference, which jsdom does not implement.
  beforeAll(() => {
    vi.stubGlobal("matchMedia", () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
  });
  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it("shows a toast from a new screen", async () => {
    render(<AppToasters />);
    act(() => {
      toast.error("Invalid email or password");
    });
    expect(await screen.findByText("Invalid email or password")).toBeInTheDocument();
  });

  it("still shows a toast from a legacy screen", async () => {
    render(<AppToasters />);
    act(() => {
      legacyToast.success("Expense added");
    });
    expect(await screen.findByText("Expense added")).toBeInTheDocument();
  });
});
