import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/auth-client", () => ({ authClient: {} }));
vi.mock("@/lib/analytics", () => ({
  track: vi.fn(),
  identify: vi.fn(),
  captureException: vi.fn(),
}));

import { renderInRouter } from "@/components/v2/shell/__tests__/render-in-router";
import SignInForm from "../sign-in-form";
import SignUpForm from "../sign-up-form";

/* Someone invited to a group who switches forms keeps where they were going. */
describe.each([
  ["sign-in", SignInForm, /sign up/i, "/auth/signup"],
  ["sign-up", SignUpForm, /sign in/i, "/auth/login"],
])("the link away from %s", (_, Form, name, path) => {
  const target = async (redirectTo: string | undefined) => {
    await renderInRouter(<Form redirectTo={redirectTo} />, "/inbox");
    const link = await screen.findByRole("link", { name });
    return new URL(link.getAttribute("href")!, "https://rakoi.invalid");
  };

  it("keeps where the person was going", async () => {
    const url = await target("/join?code=ABC12345");

    expect(url.pathname).toBe(path);
    expect(url.searchParams.get("redirect")).toBe("/join?code=ABC12345");
  });

  it("never passes on an address outside the app", async () => {
    const url = await target("https://evil.example/join");

    expect(url.pathname).toBe(path);
    expect(url.searchParams.get("redirect")).toBe("/inbox");
  });

  it("adds nothing when there was nowhere to go", async () => {
    const url = await target(undefined);

    expect(url.pathname + url.search).toBe(path);
  });
});
