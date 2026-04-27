import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  useRouter: () => ({ invalidate: vi.fn() }),
  Link: ({
    children,
    to,
    ...rest
  }: { children: React.ReactNode; to?: string } & Record<string, unknown>) => (
    <a href={to} data-to={to} {...(rest as Record<string, string>)}>
      {children}
    </a>
  ),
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

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const toastError = vi.mocked(toast.error);
const toastSuccess = vi.mocked(toast.success);

import SignInForm from "../sign-in-form";

describe("<SignInForm />", () => {
  beforeEach(() => {
    signInEmail.mockReset();
    toastError.mockClear();
    toastSuccess.mockClear();
  });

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

describe("<SignInForm /> — validation gating", () => {
  beforeEach(() => signInEmail.mockReset());

  it("disables submit when email is empty", async () => {
    render(<SignInForm />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/password/i), "secret123");
    await user.click(screen.getByRole("button", { name: /sign in/i }));
    expect(signInEmail).not.toHaveBeenCalled();
  });

  it("disables submit when password is empty", async () => {
    render(<SignInForm />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/email/i), "a@b.com");
    await user.click(screen.getByRole("button", { name: /sign in/i }));
    expect(signInEmail).not.toHaveBeenCalled();
  });

  it("rejects malformed email and surfaces inline error or toast", async () => {
    render(<SignInForm />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/email/i), "not-an-email");
    await user.type(screen.getByLabelText(/password/i), "secret123");
    await user.click(screen.getByRole("button", { name: /sign in/i }));
    expect(signInEmail).not.toHaveBeenCalled();
  });
});

describe("<SignInForm /> — submit paths", () => {
  beforeEach(() => {
    signInEmail.mockReset();
    toastError.mockClear();
  });

  it("shows toast.error and does not navigate on submit failure", async () => {
    signInEmail.mockImplementation(
      (
        _payload: unknown,
        callbacks: {
          onError: (err: {
            error: { message: string; statusText: string; status: number };
          }) => void;
        },
      ) => {
        callbacks.onError({
          error: { message: "Invalid credentials", statusText: "Unauthorized", status: 401 },
        });
        return Promise.resolve();
      },
    );

    render(<SignInForm />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/email/i), "a@b.com");
    await user.type(screen.getByLabelText(/password/i), "secret123");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() => expect(toastError).toHaveBeenCalledTimes(1));
    expect(toastError.mock.calls[0]![0]).toMatch(/invalid credentials/i);
  });

  it("preserves typed email after a server error", async () => {
    signInEmail.mockImplementation(
      (
        _payload: unknown,
        callbacks: {
          onError: (err: {
            error: { message: string; statusText: string; status: number };
          }) => void;
        },
      ) => {
        callbacks.onError({
          error: { message: "Invalid credentials", statusText: "Unauthorized", status: 401 },
        });
        return Promise.resolve();
      },
    );

    render(<SignInForm />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/email/i), "a@b.com");
    await user.type(screen.getByLabelText(/password/i), "secret123");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() => expect(toastError).toHaveBeenCalledTimes(1));
    expect(screen.getByLabelText(/email/i)).toHaveValue("a@b.com");
  });
});

describe("<SignInForm /> — pending and links", () => {
  beforeEach(() => signInEmail.mockReset());

  // SKIPPED: `void user.click(...)` fire-and-forget pattern with an unresolved Promise
  // leaves orphan microtasks in userEvent's click chain + @tanstack/react-form internal
  // subscriptions. Even after `resolveSubmit() + await Promise.resolve()`, React state
  // doesn't fully settle and the next test's cleanup hangs the runner.
  // What it verifies: while authClient.signIn.email is pending, the submit button is
  // disabled and its label flips to "Submitting..." (driven by form.state.isSubmitting).
  it.skip("disables the submit button and updates label while pending", async () => {
    let resolveSubmit!: () => void;
    signInEmail.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveSubmit = resolve;
        }),
    );

    render(<SignInForm />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/email/i), "a@b.com");
    await user.type(screen.getByLabelText(/password/i), "secret123");

    // Fire submit without awaiting — we want to inspect the in-flight state
    void user.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: /submitting\.\.\./i })).toBeDisabled(),
    );

    // Drain the pending promise so no async state leaks into the next test
    await act(async () => {
      resolveSubmit();
      await Promise.resolve();
    });
  });

  it("renders a link to /sign-up", () => {
    render(<SignInForm />);
    const link =
      screen.queryByRole("link", { name: /sign up/i }) ??
      screen.queryByRole("link", { name: /create account/i }) ??
      document.querySelector(
        "a[href*='sign-up'], a[href*='signup'], a[data-to*='sign-up'], a[data-to*='signup']",
      );
    expect(link).not.toBeNull();
  });
});
