import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const signOut = vi.fn();
vi.mock("@/lib/auth/auth-client", () => ({
  authClient: { signOut: () => signOut() },
}));

import { ErrorFallback } from "../error-fallback";

describe("<ErrorFallback />", () => {
  let consoleError: ReturnType<typeof vi.spyOn>;
  const location = { href: "", reload: vi.fn() };

  beforeEach(() => {
    signOut.mockReset().mockResolvedValue(undefined);
    location.href = "";
    location.reload.mockReset();
    consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("location", location);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    consoleError.mockRestore();
  });

  it("logs the error without showing it", () => {
    const { container } = render(<ErrorFallback error={new Error("db password leaked")} />);
    expect(consoleError).toHaveBeenCalledWith("[ErrorFallback]", expect.any(Error));
    expect(screen.queryByText(/db password/)).not.toBeInTheDocument();
    expect(screen.getByTestId("error-fallback")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "Something went wrong" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Please try again or contact support.")).toBeInTheDocument();
    expect(container.querySelector('[data-ui="v2"]')).not.toBeNull();
  });

  it("offers a way home and a reload", async () => {
    const user = userEvent.setup();
    render(<ErrorFallback error={null} />);
    expect(screen.getByRole("link", { name: "Go to home" })).toHaveAttribute("href", "/groups");
    expect(screen.getByRole("link", { name: "Rakoi" })).toHaveAttribute("href", "/groups");
    await user.click(screen.getByRole("button", { name: "Reload page" }));
    expect(location.reload).toHaveBeenCalledTimes(1);
  });

  it("signs out and goes to login, even if signing out fails", async () => {
    signOut.mockRejectedValue(new Error("offline"));
    const user = userEvent.setup();
    render(<ErrorFallback error={null} />);
    await user.click(screen.getByRole("button", { name: "Sign out" }));
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(location.href).toBe("/auth/login");
  });
});
