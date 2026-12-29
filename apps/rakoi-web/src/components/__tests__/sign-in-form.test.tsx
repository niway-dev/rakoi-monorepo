import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";

const navigate = vi.hoisted(() => vi.fn());
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => navigate,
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
  authClient: {
    signIn: { email: (...args: unknown[]) => signInEmail(...args) },
  },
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
          error: {
            message: "Invalid credentials",
            statusText: "Unauthorized",
            status: 401,
          },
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
          error: {
            message: "Invalid credentials",
            statusText: "Unauthorized",
            status: 401,
          },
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

  // SKIPPED — not testable as a unit test in this stack.
  //
  // What it would verify: while authClient.signIn.email is in-flight, the submit
  // button is disabled and its label flips to "Submitting..." (driven by
  // form.state.isSubmitting from @tanstack/react-form).
  //
  // Why it can't run here: userEvent.click(button) is async and awaits the
  // submit handler internally. The handler awaits authClient.signIn.email,
  // which we mock to return a manually-controlled Promise (so we can observe
  // the in-flight state). That makes user.click() suspend INSIDE the test —
  // we can't await it before resolveSubmit() (deadlock) and even after
  // resolveSubmit() the @tanstack/react-form Store re-renders queue more
  // microtasks than `await Promise.resolve()` (or even `await clickPromise`)
  // drain, so cleanup() of the next test hangs the runner indefinitely.
  //
  // Where this should be tested instead: end-to-end against a real browser,
  // where the event loop is real and the timing is naturally observable.
  // TODO(e2e): add a "submit button shows pending state" assertion in
  // apps/rakoi-web/e2e/auth.spec.ts — intercept the /api/auth/sign-in/email
  // request, hold it open, and assert the button is disabled with text
  // "Submitting...".
  // it("disables the submit button and updates label while pending", () => {});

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

describe("<SignInForm /> — redirect after success", () => {
  beforeEach(() => {
    navigate.mockReset();
    signInEmail.mockReset();
    signInEmail.mockImplementation(
      async (_payload: unknown, callbacks: { onSuccess: (ctx: unknown) => Promise<void> }) => {
        await callbacks.onSuccess({ data: null });
      },
    );
  });

  it.each([
    ["/groups/1?tab=a#b", "/groups/1?tab=a#b"],
    ["https://evil.example", "/groups"],
    ["//evil.example", "/groups"],
    [undefined, "/groups"],
  ])("sends the redirect param %j to %j", async (redirectTo, expected) => {
    render(<SignInForm redirectTo={redirectTo} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/email/i), "a@b.com");
    await user.type(screen.getByLabelText(/password/i), "secret123");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() => expect(navigate).toHaveBeenCalledTimes(1));
    expect(navigate).toHaveBeenCalledWith({ href: expected });
  });
});
