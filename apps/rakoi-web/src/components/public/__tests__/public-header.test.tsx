import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const setLocale = vi.hoisted(() => vi.fn());
vi.mock("@rakoi/i18n", async () => {
  const { default: en } = await import("../../../../../../packages/i18n/messages/en.json");
  const messages = en as unknown as Record<string, Record<string, string>>;
  return {
    useTranslations: (ns: string) => (key: string, params?: Record<string, string | number>) =>
      (messages[ns]?.[key] ?? key).replace(/\{(\w+)\}/g, (_, name) => String(params?.[name])),
    useLocale: () => ({ locale: "en", setLocale }),
    AVAILABLE_LOCALES: ["en", "es"],
  };
});

const router = vi.hoisted(() => ({ invalidate: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
  useRouter: () => router,
  Link: ({
    children,
    to,
    search,
    ...rest
  }: {
    children?: React.ReactNode;
    to?: string;
    search?: Record<string, string>;
  } & Record<string, unknown>) => (
    <a
      href={search ? `${to}?${new URLSearchParams(search)}` : to}
      {...(rest as Record<string, string>)}
    >
      {children}
    </a>
  ),
}));

const setTheme = vi.hoisted(() => vi.fn());
vi.mock("@/server-functions/set-theme", () => ({ setTheme }));

const signOut = vi.hoisted(() => vi.fn());
const toastError = vi.hoisted(() => vi.fn());
vi.mock("@rakoi/web-ui/v2", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@rakoi/web-ui/v2")>()),
  toast: { error: toastError },
}));
const captureException = vi.hoisted(() => vi.fn());
vi.mock("@/lib/analytics", () => ({ captureException }));
vi.mock("@/hooks/use-session", () => ({ useSignOut: () => ({ mutate: signOut }) }));

import { PublicHeader } from "../public-header";

const renderHeader = (props: Partial<React.ComponentProps<typeof PublicHeader>> = {}) =>
  render(
    <PublicHeader
      isAuthenticated={false}
      userName={undefined as never}
      userEmail={undefined as never}
      theme="dark"
      {...props}
    />,
  );

const signedIn = {
  isAuthenticated: true,
  userName: "Cristian Sotomayor",
  userEmail: "cristian@example.com",
};

beforeEach(() => {
  setLocale.mockReset();
  setTheme.mockReset();
  signOut.mockReset();
  toastError.mockReset();
  captureException.mockReset();
  router.invalidate.mockReset();
});

describe("<PublicHeader /> — signed out", () => {
  it("links home and to sign in, without the app navigation", () => {
    renderHeader();
    expect(screen.getByRole("link", { name: "Rakoi" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: "Sign In" })).toHaveAttribute("href", "/auth/login");
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Inbox" })).not.toBeInTheDocument();
  });

  it("changes the language", async () => {
    const user = userEvent.setup();
    renderHeader();
    await user.click(screen.getByRole("button", { name: /language/i }));
    await user.click(await screen.findByRole("menuitemradio", { name: "ES" }));
    expect(setLocale).toHaveBeenCalledWith("es");
  });
});

describe("<PublicHeader /> — signed in", () => {
  it("links the logo to the inbox and shows wallet and splits", () => {
    renderHeader(signedIn);
    expect(screen.getByRole("link", { name: "Rakoi" })).toHaveAttribute("href", "/inbox");
    expect(screen.getByRole("link", { name: "Wallet" })).toHaveAttribute("href", "/wallet");
    expect(screen.getByRole("link", { name: "Splits" })).toHaveAttribute("href", "/groups");
    expect(screen.queryByRole("link", { name: "Sign In" })).not.toBeInTheDocument();
  });

  it("links to the inbox", () => {
    renderHeader(signedIn);
    expect(screen.getByRole("link", { name: "Inbox" })).toHaveAttribute("href", "/inbox");
  });

  it("offers the account actions", async () => {
    const user = userEvent.setup();
    renderHeader(signedIn);
    await user.click(screen.getByRole("button", { name: "Account menu, Cristian Sotomayor" }));

    expect(await screen.findByRole("menuitem", { name: "Friends" })).toHaveAttribute(
      "href",
      "/inbox?friends=list",
    );
    expect(screen.getByText("cristian@example.com")).toBeInTheDocument();

    await user.click(screen.getByRole("menuitem", { name: "Light mode" }));
    await waitFor(() => expect(setTheme).toHaveBeenCalledWith({ data: "light" }));
    expect(router.invalidate).toHaveBeenCalled();
  });

  it("reports a theme change that fails", async () => {
    setTheme.mockRejectedValueOnce(new Error("nope"));
    const user = userEvent.setup();
    renderHeader(signedIn);

    await user.click(screen.getByRole("button", { name: /account menu/i }));
    await user.click(await screen.findByRole("menuitem", { name: "Light mode" }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith("Could not change the theme"));
    expect(captureException).toHaveBeenCalledWith(expect.any(Error), { source: "toggle_theme" });
  });

  it("signs out from the account menu", async () => {
    const user = userEvent.setup();
    renderHeader(signedIn);
    await user.click(screen.getByRole("button", { name: /account menu/i }));
    await user.click(await screen.findByRole("menuitem", { name: "Sign Out" }));
    expect(signOut).toHaveBeenCalled();
  });
});
