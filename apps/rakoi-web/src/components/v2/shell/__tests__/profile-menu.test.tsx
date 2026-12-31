import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server-functions/set-theme", () => ({ setTheme: vi.fn() }));
vi.mock("@/lib/analytics", () => ({ captureException: vi.fn() }));
vi.mock("@rakoi/web-ui/v2", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@rakoi/web-ui/v2")>()),
  toast: { success: vi.fn(), error: vi.fn() },
}));
const signOut = vi.fn();
vi.mock("@/hooks/use-session", () => ({ useSignOut: () => ({ mutate: signOut }) }));

import { useLocale } from "@rakoi/i18n";
import { toast } from "@rakoi/web-ui/v2";
import { captureException } from "@/lib/analytics";
import { setTheme } from "@/server-functions/set-theme";
import { ProfileMenu } from "../profile-menu";
import { renderInRouter } from "./render-in-router";

const onOpenFriends = vi.fn();

async function openMenu(theme: "light" | "dark" = "light") {
  const user = userEvent.setup();
  const view = await renderInRouter(
    <ProfileMenu
      user={{ name: "Andrea Salas", email: "andrea@example.com" }}
      theme={theme}
      onOpenFriends={onOpenFriends}
    />,
  );
  await user.click(screen.getByRole("button", { name: "Account menu" }));
  await screen.findByRole("menu");
  return { user, ...view };
}

beforeEach(() => vi.clearAllMocks());

describe("ProfileMenu", () => {
  it("says who is signed in", async () => {
    await openMenu();

    expect(screen.getByRole("menu")).toHaveTextContent("Andrea Salas");
    expect(screen.getByRole("menu")).toHaveTextContent("andrea@example.com");
  });

  it("opens Friends", async () => {
    const { user } = await openMenu();

    await user.click(screen.getByRole("menuitem", { name: "Friends" }));

    expect(onOpenFriends).toHaveBeenCalledOnce();
  });

  it.each([
    ["light", "Dark mode", "dark"],
    ["dark", "Light mode", "light"],
  ] as const)("switches the %s theme", async (theme, item, next) => {
    const { user, router } = await openMenu(theme);
    const invalidate = vi.spyOn(router, "invalidate");

    await user.click(screen.getByRole("menuitem", { name: item }));

    expect(setTheme).toHaveBeenCalledWith({ data: next });
    await waitFor(() => expect(invalidate).toHaveBeenCalled());
  });

  it("reports a theme change that fails", async () => {
    vi.mocked(setTheme).mockRejectedValueOnce(new Error("nope"));
    const { user } = await openMenu();

    await user.click(screen.getByRole("menuitem", { name: "Dark mode" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Could not change the theme"));
    expect(captureException).toHaveBeenCalledWith(expect.any(Error), { source: "toggle_theme" });
  });

  it("changes the language", async () => {
    const { user } = await openMenu();

    expect(screen.getByRole("menuitemradio", { name: "English" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await user.click(screen.getByRole("menuitemradio", { name: "Español" }));

    expect(useLocale().setLocale).toHaveBeenCalledWith("es");
  });

  it("signs out", async () => {
    const { user } = await openMenu();

    await user.click(screen.getByRole("menuitem", { name: "Sign Out" }));

    expect(signOut).toHaveBeenCalledOnce();
  });
});
