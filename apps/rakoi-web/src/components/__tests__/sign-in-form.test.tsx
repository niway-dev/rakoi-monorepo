import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  useRouter: () => ({ invalidate: vi.fn() }),
}));

const signInEmail = vi.fn();
vi.mock("@/lib/auth/auth-client", () => ({
  authClient: { signIn: { email: (...args: unknown[]) => signInEmail(...args) } },
}));

vi.mock("@/lib/analytics", () => ({
  track: vi.fn(),
  identify: vi.fn(),
  captureException: vi.fn(),
}));

import SignInForm from "../sign-in-form";

describe("<SignInForm />", () => {
  beforeEach(() => signInEmail.mockReset());

  it("rejects submit when fields are empty", async () => {
    render(<SignInForm />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /sign in/i }));
    // TanStack Form zod validator should block the submit — auth client must not fire.
    expect(signInEmail).not.toHaveBeenCalled();
  });

  it("calls authClient.signIn.email with the typed credentials", async () => {
    render(<SignInForm />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/email/i), "a@b.com");
    await user.type(screen.getByLabelText(/password/i), "secret123");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() => expect(signInEmail).toHaveBeenCalledTimes(1));
    const [payload] = signInEmail.mock.calls[0]!;
    expect(payload).toMatchObject({ email: "a@b.com", password: "secret123" });
  });
});
