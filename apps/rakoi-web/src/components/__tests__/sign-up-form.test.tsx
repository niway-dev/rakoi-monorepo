import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "@rakoi/web-ui/v2";

vi.mock("@rakoi/web-ui/v2", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@rakoi/web-ui/v2")>()),
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("@/lib/analytics", () => ({
  track: vi.fn(),
  identify: vi.fn(),
  captureException: vi.fn(),
}));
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

const signUpMock = vi.fn();
vi.mock("@/lib/auth/auth-client", () => ({
  authClient: {
    signUp: { email: (...args: unknown[]) => signUpMock(...args) },
  },
}));

const toastError = vi.mocked(toast.error);
const toastSuccess = vi.mocked(toast.success);

import SignUpForm from "../sign-up-form";
import { track, identify, captureException } from "@/lib/analytics";

const getNameInput = () => screen.getByLabelText(/name/i);
const getEmailInput = () => screen.getByLabelText(/email/i);
const getPasswordInput = () => screen.getByLabelText(/password/i);
const getSubmitButton = () => screen.getByRole("button", { name: /sign up/i });

describe("<SignUpForm /> — validation", () => {
  beforeEach(() => {
    signUpMock.mockReset();
    toastError.mockClear();
    toastSuccess.mockClear();
  });

  it("disables submit when name is empty", async () => {
    render(<SignUpForm />);
    const user = userEvent.setup();

    await user.type(getEmailInput(), "test@example.com");
    await user.type(getPasswordInput(), "password123");

    await user.click(getSubmitButton());

    expect(signUpMock).not.toHaveBeenCalled();
  });

  it("disables submit when email is empty", async () => {
    render(<SignUpForm />);
    const user = userEvent.setup();

    await user.type(getNameInput(), "Alice");
    await user.type(getPasswordInput(), "password123");

    await user.click(getSubmitButton());

    expect(signUpMock).not.toHaveBeenCalled();
  });

  it("rejects malformed email", async () => {
    render(<SignUpForm />);
    const user = userEvent.setup();

    await user.type(getNameInput(), "Alice");
    await user.type(getEmailInput(), "not-an-email");
    await user.type(getPasswordInput(), "password123");
    await user.click(getSubmitButton());

    // Form has type="email" native validation + Zod onSubmit validator — auth must not be called
    expect(signUpMock).not.toHaveBeenCalled();
  });

  it("disables submit when password is empty", async () => {
    render(<SignUpForm />);
    const user = userEvent.setup();

    await user.type(getNameInput(), "Alice");
    await user.type(getEmailInput(), "test@example.com");

    await user.click(getSubmitButton());

    expect(signUpMock).not.toHaveBeenCalled();
  });

  it("rejects password below minimum length", async () => {
    render(<SignUpForm />);
    const user = userEvent.setup();

    await user.type(getNameInput(), "Alice");
    await user.type(getEmailInput(), "test@example.com");
    await user.type(getPasswordInput(), "short");
    await user.click(getSubmitButton());

    await waitFor(() =>
      expect(screen.getByText(/password must be at least 8 characters/i)).toBeInTheDocument(),
    );
  });
});

describe("<SignUpForm /> — submit paths", () => {
  beforeEach(() => {
    signUpMock.mockReset();
    toastError.mockClear();
    toastSuccess.mockClear();
  });

  it("calls authClient.signUp.email with { name, email, password } on success", async () => {
    signUpMock.mockImplementation(
      (
        _payload: unknown,
        callbacks: {
          onSuccess: (ctx: { data: { user: { id: string; email: string; name: string } } }) => void;
        },
      ) => {
        callbacks.onSuccess({
          data: {
            user: { id: "u1", email: "alice@example.com", name: "Alice" },
          },
        });
        return Promise.resolve();
      },
    );

    render(<SignUpForm />);
    const user = userEvent.setup();

    await user.type(getNameInput(), "Alice");
    await user.type(getEmailInput(), "alice@example.com");
    await user.type(getPasswordInput(), "password123");
    await user.click(getSubmitButton());

    await waitFor(() => expect(signUpMock).toHaveBeenCalledTimes(1));

    const [payload] = signUpMock.mock.calls[0]!;
    expect(payload).toMatchObject({
      name: "Alice",
      email: "alice@example.com",
      password: "password123",
    });
  });

  it("shows toast.error on server error and preserves inputs", async () => {
    signUpMock.mockImplementation(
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
            message: "Something went wrong",
            statusText: "Internal Server Error",
            status: 500,
          },
        });
        return Promise.resolve();
      },
    );

    render(<SignUpForm />);
    const user = userEvent.setup();

    await user.type(getNameInput(), "Alice");
    await user.type(getEmailInput(), "alice@example.com");
    await user.type(getPasswordInput(), "password123");
    await user.click(getSubmitButton());

    await waitFor(() => expect(toastError).toHaveBeenCalledTimes(1));
    expect(toastError.mock.calls[0]![0]).toMatch(/something went wrong/i);
    expect(getEmailInput()).toHaveValue("alice@example.com");
  });

  it("shows toast.error on duplicate-email response and preserves inputs", async () => {
    signUpMock.mockImplementation(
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
            message: "Email already exists",
            statusText: "Conflict",
            status: 409,
          },
        });
        return Promise.resolve();
      },
    );

    render(<SignUpForm />);
    const user = userEvent.setup();

    await user.type(getNameInput(), "Alice");
    await user.type(getEmailInput(), "duplicate@example.com");
    await user.type(getPasswordInput(), "password123");
    await user.click(getSubmitButton());

    await waitFor(() => expect(toastError).toHaveBeenCalledTimes(1));
    expect(toastError.mock.calls[0]![0]).toMatch(/email already exists/i);
    expect(getEmailInput()).toHaveValue("duplicate@example.com");
  });
});

describe("<SignUpForm /> — pending and links", () => {
  beforeEach(() => {
    signUpMock.mockReset();
    toastError.mockClear();
  });

  // SKIPPED — not testable as a unit test in this stack.
  // Same root cause as sign-in-form's "disables the submit button ... while pending":
  // userEvent.click(button) awaits the submit handler, which awaits authClient.signUp.email,
  // which we'd need to keep pending to observe the in-flight state — that suspends user.click()
  // mid-execution and leaves @tanstack/react-form Store re-renders queued past anything we
  // can drain (await Promise.resolve / await clickPromise), hanging cleanup() of the next test.
  //
  // What it would verify: while authClient.signUp.email is in-flight, the submit button is
  // disabled and its label is "Submitting..." instead of "Sign Up".
  //
  // TODO(e2e): cover in apps/rakoi-web/e2e/auth.spec.ts — intercept
  // /api/auth/sign-up/email, hold it open, assert the disabled+"Submitting..." state.

  it("renders a link to /sign-in", () => {
    render(<SignUpForm />);

    const link =
      screen.queryByRole("link", { name: /sign in/i }) ??
      document.querySelector(
        "a[href*='sign-in'], a[href*='signin'], a[href*='login'], a[data-to*='sign-in'], a[data-to*='signin'], a[data-to*='login']",
      );
    expect(link).not.toBeNull();
  });
});

describe("<SignUpForm /> — redirect after success", () => {
  beforeEach(() => {
    navigate.mockReset();
    signUpMock.mockReset();
    signUpMock.mockImplementation(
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
    render(<SignUpForm redirectTo={redirectTo} />);
    const user = userEvent.setup();
    await user.type(getNameInput(), "Alice");
    await user.type(getEmailInput(), "a@b.com");
    await user.type(getPasswordInput(), "password123");
    await user.click(getSubmitButton());

    await waitFor(() => expect(navigate).toHaveBeenCalledTimes(1));
    expect(navigate).toHaveBeenCalledWith({ href: expected });
  });
});

describe("<SignUpForm /> — v2 screen", () => {
  beforeEach(() => {
    signUpMock.mockReset();
    vi.mocked(track).mockClear();
    vi.mocked(identify).mockClear();
    vi.mocked(captureException).mockClear();
    toastSuccess.mockClear();
  });

  const fillValid = async () => {
    const user = userEvent.setup();
    await user.type(getNameInput(), "Alice");
    await user.type(getEmailInput(), "alice@example.com");
    await user.type(getPasswordInput(), "password123");
    await user.click(getSubmitButton());
  };

  it("is a v2 screen headed by the create account title", () => {
    const { container } = render(<SignUpForm />);
    expect(container.querySelector('[data-ui="v2"]')).not.toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: "Create Account" })).toBeInTheDocument();
  });

  it("marks each invalid field and describes it with its error", async () => {
    render(<SignUpForm />);
    const user = userEvent.setup();
    await user.type(getNameInput(), "a");
    await user.type(getEmailInput(), "ana@local");
    await user.type(getPasswordInput(), "123");
    await user.click(getSubmitButton());

    await waitFor(() => expect(getNameInput()).toHaveAttribute("aria-invalid", "true"));
    expect(getNameInput()).toHaveAccessibleDescription("Name must be at least 2 characters");
    expect(getEmailInput()).toHaveAccessibleDescription("Invalid email address");
    expect(screen.getAllByRole("alert")).toHaveLength(3);
  });

  it("tracks, identifies and confirms a successful sign up", async () => {
    signUpMock.mockImplementation(
      async (_payload: unknown, callbacks: { onSuccess: (ctx: unknown) => Promise<void> }) => {
        await callbacks.onSuccess({
          data: { user: { id: "u1", email: "alice@example.com", name: "Alice" } },
        });
      },
    );
    render(<SignUpForm />);
    await fillValid();

    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith("Sign up successful"));
    expect(track).toHaveBeenCalledWith("sign_up_success");
    expect(identify).toHaveBeenCalledWith("u1", { email: "alice@example.com", name: "Alice" });
  });

  it("tracks and captures a rejected sign up", async () => {
    signUpMock.mockImplementation(
      async (_payload: unknown, callbacks: { onError: (e: unknown) => void }) => {
        callbacks.onError({
          error: { message: "User already exists", statusText: "Unprocessable", status: 422 },
        });
      },
    );
    render(<SignUpForm />);
    await fillValid();

    await waitFor(() =>
      expect(track).toHaveBeenCalledWith("sign_up_failed", { error: "User already exists" }),
    );
    expect(captureException).toHaveBeenCalledWith(expect.any(Error), {
      source: "sign_up",
      statusCode: 422,
    });
  });
});
