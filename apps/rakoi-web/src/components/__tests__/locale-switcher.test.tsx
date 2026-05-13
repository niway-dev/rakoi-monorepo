import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const mockSetLocale = vi.fn();

vi.mock("@rakoi/i18n", () => ({
  useLocale: () => ({ locale: "en", setLocale: mockSetLocale }),
  AVAILABLE_LOCALES: ["en", "es"],
  useTranslations: () => (key: string) => key,
  I18nProvider: ({ children }: { children: unknown }) => children,
}));

import { LocaleSwitcherCompact } from "../locale-switcher";

beforeEach(() => {
  mockSetLocale.mockReset();
});

describe("<LocaleSwitcherCompact />", () => {
  it("displays the current locale in uppercase", () => {
    render(<LocaleSwitcherCompact />);
    expect(screen.getByRole("button", { name: /en/i })).toBeInTheDocument();
  });

  it("calls setLocale with the selected locale when an option is clicked", async () => {
    const user = userEvent.setup();
    render(<LocaleSwitcherCompact />);
    await user.click(screen.getByRole("button", { name: /en/i }));
    await user.click(await screen.findByRole("menuitem", { name: /es/i }));
    expect(mockSetLocale).toHaveBeenCalledWith("es");
  });
});
